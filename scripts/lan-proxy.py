#!/usr/bin/env python3
"""LAN reverse proxy for OpenTV Web Studio.

Listens on 192.168.1.122:41730 and forwards to 127.0.0.1:41731 with the
loopback Host/Origin headers that OpenTV's local request guard expects.
Standard library only; supports streaming bodies and SSE responses.
"""
import asyncio
import logging
import sys

LISTEN_HOST = "192.168.1.122"
LISTEN_PORT = 41730
BACKEND_HOST = "127.0.0.1"
BACKEND_PORT = 41731
BACKEND_ORIGIN = f"http://{BACKEND_HOST}:{BACKEND_PORT}"
MAX_HEADER_BYTES = 65536

DROP_HEADERS = {
    "forwarded",
    "x-forwarded-for",
    "x-forwarded-host",
    "x-forwarded-proto",
    "x-real-ip",
}

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
    stream=sys.stdout,
)
log = logging.getLogger("opentv-lan-proxy")


def rewrite_headers(raw_headers: bytes) -> bytes:
    text = raw_headers.decode("iso-8859-1")
    lines = text.split("\r\n")
    request_line = lines[0]
    out = [request_line]
    original_host = ""
    for line in lines[1:]:
        if not line:
            continue
        if ":" not in line:
            continue
        name, value = line.split(":", 1)
        lname = name.strip().lower()
        val = value.strip()
        if lname in DROP_HEADERS:
            continue
        if lname == "host":
            original_host = val
            out.append(f"Host: {BACKEND_HOST}:{BACKEND_PORT}")
        elif lname == "origin":
            out.append(f"Origin: {BACKEND_ORIGIN}")
        elif lname == "referer":
            if original_host:
                for prefix in (
                    f"http://{original_host}",
                    f"https://{original_host}",
                ):
                    if val.startswith(prefix):
                        val = BACKEND_ORIGIN + val[len(prefix):]
                        break
            elif val.startswith("http://") or val.startswith("https://"):
                # Fallback: replace authority part.
                scheme_end = val.find("://") + 3
                path_start = val.find("/", scheme_end)
                path_part = val[path_start:] if path_start != -1 else "/"
                val = BACKEND_ORIGIN + path_part
            out.append(f"Referer: {val}")
        elif lname == "connection":
            continue
        else:
            out.append(line)
    if not any(h.lower().startswith("host:") for h in out[1:]):
        out.append(f"Host: {BACKEND_HOST}:{BACKEND_PORT}")
    out.append("Connection: close")
    return ("\r\n".join(out) + "\r\n\r\n").encode("iso-8859-1")


async def read_header_block(reader: asyncio.StreamReader):
    data = bytearray()
    while b"\r\n\r\n" not in data:
        chunk = await reader.read(8192)
        if not chunk:
            return bytes(data) if data else None
        data.extend(chunk)
        if len(data) > MAX_HEADER_BYTES:
            raise ValueError("HTTP header block too large")
    idx = data.index(b"\r\n\r\n") + 4
    # Return header + any body bytes already buffered in this read.
    return bytes(data[:idx]), bytes(data[idx:])  # type: ignore[return-value]


async def pipe(src: asyncio.StreamReader, dst: asyncio.StreamWriter, close_dst: bool = True) -> None:
    try:
        while True:
            chunk = await src.read(65536)
            if not chunk:
                break
            dst.write(chunk)
            await dst.drain()
    except (ConnectionResetError, BrokenPipeError, asyncio.CancelledError):
        pass
    except Exception as exc:
        log.debug("pipe ended: %r", exc)
    finally:
        if close_dst:
            try:
                dst.write_eof()
                await dst.drain()
            except Exception:
                pass


async def handle_client(client_reader: asyncio.StreamReader, client_writer: asyncio.StreamWriter) -> None:
    backend_writer = None
    try:
        result = await asyncio.wait_for(read_header_block(client_reader), timeout=60)
        if not result:
            client_writer.close()
            await client_writer.wait_closed()
            return
        header_block, extra_body = result  # type: ignore[misc]
        if b"\r\n\r\n" not in header_block:
            client_writer.close()
            await client_writer.wait_closed()
            return

        backend_reader, backend_writer = await asyncio.wait_for(
            asyncio.open_connection(BACKEND_HOST, BACKEND_PORT), timeout=15
        )
        backend_writer.write(rewrite_headers(header_block))
        if extra_body:
            backend_writer.write(extra_body)
        await backend_writer.drain()

        # Client -> backend (body stream) and backend -> client (response/SSE stream).
        c2b = asyncio.create_task(pipe(client_reader, backend_writer, close_dst=True))
        b2c = asyncio.create_task(pipe(backend_reader, client_writer, close_dst=False))
        done, pending = await asyncio.wait(
            {c2b, b2c}, return_when=asyncio.FIRST_COMPLETED
        )
        if b2c in done:
            # Backend finished the response: stop forwarding client body.
            c2b.cancel()
            try:
                await c2b
            except asyncio.CancelledError:
                pass
        else:
            # Client disconnected its write side: keep reading SSE/response until backend closes
            # or a 1-hour safety timeout elapses.
            try:
                await asyncio.wait_for(b2c, timeout=3600)
            except (asyncio.TimeoutError, asyncio.CancelledError):
                b2c.cancel()
    except Exception as exc:
        log.warning("request proxy error: %r", exc)
    finally:
        if backend_writer is not None:
            backend_writer.close()
            try:
                await backend_writer.wait_closed()
            except Exception:
                pass
        client_writer.close()
        try:
            await client_writer.wait_closed()
        except Exception:
            pass


async def main() -> None:
    server = await asyncio.start_server(handle_client, LISTEN_HOST, LISTEN_PORT, backlog=256)
    log.info("OpenTV LAN proxy listening on http://%s:%d -> %s", LISTEN_HOST, LISTEN_PORT, BACKEND_ORIGIN)
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
