"""Fetch a public research URL without connecting to private network addresses."""

import email.utils
import hashlib
import http.client
import ipaddress
import json
import os
import re
import socket
import ssl
import sys
import tempfile
import time
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit

MAX_BYTES = 20 * 1024 * 1024
MAX_REDIRECTS = 5
MAX_RETRIES = 4
USER_AGENT = "ResearchComb/0.6.0 (+https://github.com/diaznakh/ResearchComb; contact via GitHub issues)"
ACCEPT = "application/pdf,text/html;q=0.9,application/xhtml+xml;q=0.9,application/xml;q=0.8,*/*;q=0.7"
DEFAULT_CACHE_TTL = 24 * 60 * 60
DEFAULT_CACHE_MAX_BYTES = 64 * 1024 * 1024
# Successful content responses: 200–206, excluding empty 204/205.
SUCCESS_STATUSES = frozenset({200, 201, 202, 203, 206})
RETRYABLE_STATUSES = frozenset({429, 500, 502, 503, 504})


def public_endpoint(url, allow_private=False):
    parsed = urlsplit(url)
    host = parsed.hostname
    if parsed.scheme not in {"http", "https"} or not host or parsed.username or parsed.password:
        raise ValueError("only public HTTP(S) URLs without credentials are allowed")
    host = host.rstrip(".").lower()
    if "." not in host or host == "home.arpa" or host.endswith((".localhost", ".local", ".internal", ".home.arpa")):
        raise ValueError("local hostnames are blocked")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        raise ValueError("IP literal URLs are blocked")
    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    addresses = {item[4][0] for item in socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)}
    if not addresses:
        raise ValueError("no addresses resolved")

    for ip_str in addresses:
        ip = ipaddress.ip_address(ip_str)
        # Block loopback, link-local, and full 0.0.0.0/8 range (including 0.1.2.3, etc.)
        if ip.is_loopback or ip.is_link_local or ip.is_unspecified or (isinstance(ip, ipaddress.IPv4Address) and ip in ipaddress.ip_network("0.0.0.0/8")):
            raise ValueError("loopback, link-local, and unspecified addresses are blocked")
        if not allow_private and not ip.is_global:
            raise ValueError("private or non-global DNS destination is blocked")

    return parsed, sorted(addresses), port


def in_no_proxy(hostname, no_proxy):
    hostname = hostname.lower()
    for entry in no_proxy.split(","):
        entry = entry.strip().lower()
        if entry == "*":
            return True
        if entry == hostname or entry.startswith(".") and hostname.endswith(entry):
            return True
        if hostname == entry.lstrip(".") or hostname.endswith("." + entry.lstrip(".")):
            return True
    return False


def cache_enabled(use_cache=None, no_cache=False, allow_private=False):
    if allow_private or no_cache or os.environ.get("RESEARCHCOMB_NO_CACHE") == "1":
        return False
    if use_cache is True:
        return True
    if use_cache is False:
        return False
    return os.environ.get("RESEARCHCOMB_CACHE") == "1"


def cache_ttl():
    raw = os.environ.get("RESEARCHCOMB_CACHE_TTL")
    if not raw:
        return DEFAULT_CACHE_TTL
    try:
        value = int(raw)
    except ValueError:
        return DEFAULT_CACHE_TTL
    if value < 0:
        return DEFAULT_CACHE_TTL
    return value


def cache_max_bytes():
    raw = os.environ.get("RESEARCHCOMB_CACHE_MAX_BYTES")
    if not raw:
        return DEFAULT_CACHE_MAX_BYTES
    try:
        value = int(raw)
    except ValueError:
        return DEFAULT_CACHE_MAX_BYTES
    if value < 0:
        return DEFAULT_CACHE_MAX_BYTES
    return value


def _is_windows():
    return os.name == "nt"


def cache_directory():
    override = os.environ.get("RESEARCHCOMB_CACHE_DIR")
    if override:
        return Path(override)
    xdg = os.environ.get("XDG_CACHE_HOME")
    if xdg:
        return Path(xdg) / "researchcomb"
    if _is_windows():
        local = os.environ.get("LOCALAPPDATA")
        return Path(local) / "researchcomb" if local else Path.home() / "AppData" / "Local" / "researchcomb"
    return Path.home() / ".cache" / "researchcomb"


def normalize_url(url):
    parsed = urlsplit(url)
    host = (parsed.hostname or "").rstrip(".").lower()
    default_port = (parsed.scheme == "https" and parsed.port == 443) or (parsed.scheme == "http" and parsed.port == 80)
    netloc = host if not parsed.port or default_port else f"{host}:{parsed.port}"
    return urlunsplit(((parsed.scheme or "https").lower(), netloc, parsed.path or "/", parsed.query, ""))


def cache_paths(url):
    normalized = normalize_url(url)
    digest = hashlib.sha256(f"{normalized}\n{USER_AGENT}".encode("utf-8")).hexdigest()
    directory = cache_directory()
    return directory, directory / f"{digest}.json", directory / f"{digest}.bin", normalized


def cache_control_no_store(value):
    if not value:
        return False
    return any(part.strip().lower().split("=", 1)[0].strip() == "no-store" for part in value.split(","))


def should_store_response(status, cache_control):
    if status == 429 or status not in SUCCESS_STATUSES:
        return False
    return not cache_control_no_store(cache_control)


def evict_cache(directory, budget):
    entries = []
    total = 0
    paired_bins = set()
    for meta_path in list(directory.glob("*.json")):
        body_path = meta_path.with_suffix(".bin")
        paired_bins.add(body_path.resolve())
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            stored_at = meta.get("stored_at", 0)
            if not isinstance(stored_at, (int, float)):
                raise ValueError("invalid stored_at")
            if not body_path.is_file():
                meta_path.unlink(missing_ok=True)
                continue
            size = body_path.stat().st_size
        except (OSError, TypeError, ValueError, json.JSONDecodeError, UnicodeError):
            meta_path.unlink(missing_ok=True)
            body_path.unlink(missing_ok=True)
            continue
        entries.append((stored_at, meta_path, body_path, size))
        total += size
    for body_path in directory.glob("*.bin"):
        try:
            resolved = body_path.resolve()
        except OSError:
            body_path.unlink(missing_ok=True)
            continue
        if resolved not in paired_bins:
            body_path.unlink(missing_ok=True)
    entries.sort()
    for _, meta_path, body_path, size in entries:
        if total <= budget:
            break
        meta_path.unlink(missing_ok=True)
        body_path.unlink(missing_ok=True)
        total -= size


def load_cache(url):
    _, meta_path, body_path, normalized = cache_paths(url)
    if not meta_path.is_file() or not body_path.is_file():
        return None
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        stored_at, ttl = meta.get("stored_at"), meta.get("ttl", DEFAULT_CACHE_TTL)
        if meta.get("url") != normalized or not isinstance(stored_at, (int, float)) or not isinstance(ttl, (int, float)):
            return None
        if time.time() - stored_at > ttl:
            return None
        return body_path.read_bytes()
    except (OSError, TypeError, ValueError, json.JSONDecodeError, UnicodeError):
        return None


def store_cache(url, body, status, cache_control):
    if not should_store_response(status, cache_control):
        return
    max_bytes = cache_max_bytes()
    if len(body) > max_bytes:
        return
    directory, meta_path, body_path, normalized = cache_paths(url)
    directory.mkdir(parents=True, exist_ok=True)
    meta_path.unlink(missing_ok=True)
    body_path.unlink(missing_ok=True)
    evict_cache(directory, max_bytes - len(body))
    meta = {"url": normalized, "stored_at": time.time(), "ttl": cache_ttl(), "status": status, "size": len(body), "user_agent": USER_AGENT}
    body_tmp, meta_tmp = body_path.with_name(body_path.name + ".tmp"), meta_path.with_name(meta_path.name + ".tmp")
    try:
        body_tmp.write_bytes(body)
        meta_tmp.write_text(json.dumps(meta), encoding="utf-8")
        body_tmp.replace(body_path)
        meta_tmp.replace(meta_path)
    except OSError:
        body_tmp.unlink(missing_ok=True)
        meta_tmp.unlink(missing_ok=True)


def _close_quietly(handle):
    if handle is None:
        return
    try:
        handle.close()
    except OSError:
        pass


def write_output(body, output, overwrite):
    output = Path(output)
    temp_path = None
    destination = None
    created = False
    try:
        if overwrite:
            fd, temp_path = tempfile.mkstemp(dir=output.parent, prefix=".safe_fetch_")
            destination = os.fdopen(fd, "wb")
            created = True
        else:
            destination = output.open("xb")
            created = True
        destination.write(body)
        destination.close()
        destination = None
        if temp_path:
            Path(temp_path).replace(output)
            temp_path = None
    except BaseException:
        _close_quietly(destination)
        if created:
            if temp_path and Path(temp_path).exists():
                Path(temp_path).unlink()
            elif not overwrite and output.exists():
                output.unlink(missing_ok=True)
        raise


def is_stub_or_challenge(body):
    if len(body) > 10240:
        return False
    text = body.lower()
    if b"http-equiv" in text and b"refresh" in text and b"content" in text:
        match = re.search(rb'content\s*=\s*["\']?(\d+)[^"\'<>]*["\']?\s+http-equiv\s*=\s*["\']?\s*refresh', text, re.I)
        if not match:
            match = re.search(rb'http-equiv\s*=\s*["\']?\s*refresh["\']?\s+content\s*=\s*["\']?(\d+)', text, re.I)
        if match and int(match.group(1)) < 5:
            return True
    if b"enable cookies" in text and b"pubmed.ncbi.nlm.nih.gov" in text:
        return True
    return False


def request_headers():
    return {"Connection": "close", "User-Agent": USER_AGENT, "Accept": ACCEPT}


def parse_retry_after(value):
    if not value:
        return None
    value = value.strip()
    if re.fullmatch(r"\d+", value):
        return max(0.0, float(value))
    try:
        when = email.utils.parsedate_to_datetime(value)
    except (TypeError, ValueError, IndexError, OverflowError):
        return None
    if when is None:
        return None
    try:
        from datetime import timezone
        if when.tzinfo is None:
            when = when.replace(tzinfo=timezone.utc)
        delay = when.timestamp() - time.time()
    except (OSError, ValueError, OverflowError):
        return None
    return max(0.0, delay)


def retry_delay(attempt, retry_after_header):
    header_delay = parse_retry_after(retry_after_header)
    if header_delay is not None:
        return min(header_delay, 60.0)
    return min(2 ** attempt, 30)


def open_connection(parsed, port, ip, proxy_url, use_proxy):
    if use_proxy:
        proxy_parsed = urlsplit(proxy_url if "://" in proxy_url else f"http://{proxy_url}")
        if proxy_parsed.scheme == "https":
            raise ValueError("https:// proxy URLs are not supported; use http:// for CONNECT proxies")
        if proxy_parsed.scheme != "http":
            raise ValueError("proxy URL must be HTTP")
        proxy_port = proxy_parsed.port or 8080
        if parsed.scheme == "https":
            options = {"timeout": 10, "context": ssl.create_default_context()}
            connection = http.client.HTTPSConnection(proxy_parsed.hostname, proxy_port, **options)
            connection.set_tunnel(parsed.hostname, port)
        else:
            connection = http.client.HTTPConnection(proxy_parsed.hostname, proxy_port, timeout=10)
            connection.set_tunnel(parsed.hostname, port)
        return connection

    cls = http.client.HTTPSConnection if parsed.scheme == "https" else http.client.HTTPConnection
    options = {"timeout": 10}
    if parsed.scheme == "https":
        options["context"] = ssl.create_default_context()
    connection = cls(parsed.hostname, port, **options)
    # Pin to validated IP to prevent DNS rebinding (TLS SNI and hostname verification still use parsed.hostname)
    connection._create_connection = lambda address, timeout, source_address=None, pinned=ip: socket.create_connection(
        (pinned, port), timeout, source_address
    )
    return connection


def request_once(parsed, addresses, port, proxy_url, use_proxy):
    target = urlunsplit(("", "", parsed.path or "/", parsed.query, ""))
    headers = request_headers()
    last_error = None
    # Proxy path: local address list is advisory; try once through the proxy.
    candidates = [None] if use_proxy else addresses
    for ip in candidates:
        connection = None
        try:
            connection = open_connection(parsed, port, ip, proxy_url, use_proxy)
            connection.request("GET", target, headers=headers)
            return connection, connection.getresponse()
        except OSError as error:
            last_error = error
            if connection is not None:
                connection.close()
            continue
    if last_error is not None:
        raise last_error
    raise OSError("no addresses to connect")


def fetch(url, output, allow_private=False, overwrite=False, use_cache=None, no_cache=False):
    if allow_private:
        proxy_url = os.environ.get("HTTPS_PROXY", os.environ.get("HTTP_PROXY")) or \
                    os.environ.get("https_proxy", os.environ.get("http_proxy"))
        no_proxy = os.environ.get("NO_PROXY", os.environ.get("no_proxy", ""))
    else:
        proxy_url = None
        no_proxy = ""
    enabled_cache = cache_enabled(use_cache, no_cache, allow_private)

    for _ in range(MAX_REDIRECTS + 1):
        parsed, addresses, port = public_endpoint(url, allow_private)
        if enabled_cache:
            cached = load_cache(url)
            if cached is not None:
                write_output(cached, output, overwrite)
                return url, len(cached)
        use_proxy = bool(proxy_url) and not in_no_proxy(parsed.hostname, no_proxy)

        attempt = 0
        redirected = False
        while True:
            connection = None
            try:
                connection, response = request_once(parsed, addresses, port, proxy_url, use_proxy)
                status = response.status
                cache_control = response.getheader("Cache-Control")
                if status in {301, 302, 303, 307, 308}:
                    location = response.getheader("Location")
                    connection.close()
                    connection = None
                    if not location:
                        raise ValueError("redirect has no destination")
                    url = urljoin(url, location)
                    redirected = True
                    break
                if status in RETRYABLE_STATUSES and attempt < MAX_RETRIES:
                    delay = retry_delay(attempt, response.getheader("Retry-After"))
                    connection.close()
                    connection = None
                    time.sleep(delay)
                    attempt += 1
                    continue
                if status not in SUCCESS_STATUSES:
                    raise ValueError(f"HTTP {status}")
                size = 0
                body = b""
                temp_path = None
                destination = None
                created = False
                try:
                    if overwrite:
                        fd, temp_path = tempfile.mkstemp(dir=Path(output).parent, prefix=".safe_fetch_")
                        destination = os.fdopen(fd, "wb")
                        created = True
                    else:
                        destination = Path(output).open("xb")
                        created = True

                    while chunk := response.read(min(65536, MAX_BYTES - size + 1)):
                        size += len(chunk)
                        if size > MAX_BYTES:
                            raise ValueError("source exceeds 20 MiB limit")
                        body += chunk
                        destination.write(chunk)
                    destination.close()
                    destination = None

                    if is_stub_or_challenge(body):
                        raise ValueError("received redirect stub or challenge page instead of content")

                    if temp_path:
                        Path(temp_path).replace(output)
                        temp_path = None
                    if enabled_cache:
                        store_cache(url, body, status, cache_control)
                    return url, size
                except BaseException:
                    _close_quietly(destination)
                    if created:
                        if temp_path and Path(temp_path).exists():
                            Path(temp_path).unlink()
                        elif not overwrite and Path(output).exists():
                            Path(output).unlink(missing_ok=True)
                    raise
            except (TimeoutError, ConnectionError, socket.timeout, socket.gaierror) as error:
                if attempt < MAX_RETRIES:
                    time.sleep(retry_delay(attempt, None))
                    attempt += 1
                    continue
                raise ValueError(f"connection failed: {error}") from error
            except OSError as error:
                # Retry only transport failures; never retry file I/O such as FileExistsError.
                if isinstance(error, (FileExistsError, FileNotFoundError, PermissionError, IsADirectoryError)):
                    raise
                if attempt < MAX_RETRIES:
                    time.sleep(retry_delay(attempt, None))
                    attempt += 1
                    continue
                raise ValueError(f"connection failed: {error}") from error
            finally:
                if connection is not None:
                    connection.close()
        if redirected:
            continue
    raise ValueError("too many redirects")


if __name__ == "__main__":
    try:
        allow_private = os.environ.get("RESEARCHCOMB_ALLOW_PRIVATE") == "1"
        args = sys.argv[1:]
        overwrite = False
        use_cache = None
        no_cache = False
        url_arg = None
        output_arg = None

        for arg in args:
            if arg == "--allow-private":
                allow_private = True
            elif arg == "--overwrite":
                overwrite = True
            elif arg == "--cache":
                use_cache = True
            elif arg == "--no-cache":
                no_cache = True
            elif arg.startswith("--"):
                raise ValueError(f"unknown option: {arg}")
            elif url_arg is None:
                url_arg = arg
            elif output_arg is None:
                output_arg = arg
            else:
                raise ValueError("too many arguments")

        if url_arg is None or output_arg is None:
            raise ValueError("usage: safe_fetch.py [--allow-private] [--overwrite] [--cache] [--no-cache] URL OUTPUT_FILE")

        final_url, size = fetch(url_arg, output_arg, allow_private, overwrite, use_cache, no_cache)
        mode = " (private addresses allowed)" if allow_private else ""
        print(f"Saved {size} bytes from {final_url} to {output_arg}{mode}")
    except (OSError, ValueError, http.client.HTTPException) as error:
        sys.exit(f"FAIL: {error}")
