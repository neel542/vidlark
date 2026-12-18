# Checks the phone link alone, over this Mac's own loopback: no phone, camera, mic or permission.
#   python3 Tests/phone_link_test.py "dist/Vidlark.app/Contents/MacOS/Vidlark"
# It starts `Vidlark --phone-test`, then asks as a phone page would and as a stranger would.
# Vidlark must not be open (the link's port would be taken). The link's code is never printed.
import json, socket, ssl, struct, subprocess, sys, time
BIN = sys.argv[1]
ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
results = []
def check(name, ok, detail=""):
    results.append(ok); print(("  ok    " if ok else "  FAIL  ") + name + (("  [" + detail + "]") if detail else ""))

def launch(seconds):
    p = subprocess.Popen([BIN, "--phone-test", str(seconds)], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    line = p.stdout.readline().strip()
    if not line.startswith("https://"): return p, None, line
    return p, line.split("/")[3], ""

def conn():
    s = ctx.wrap_socket(socket.create_connection(("127.0.0.1", 8791), timeout=5), server_hostname="localhost")
    return s

def request(s, method, path, body=b"", headers=None):
    head = "%s %s HTTP/1.1\r\nHost: localhost\r\nContent-Length: %d\r\n" % (method, path, len(body))
    for k, v in (headers or {}).items(): head += "%s: %s\r\n" % (k, v)
    s.sendall(head.encode() + b"\r\n" + body)
    data = b""
    while b"\r\n\r\n" not in data:
        chunk = s.recv(65536)
        if not chunk: return None, b""
        data += chunk
    head, _, rest = data.partition(b"\r\n\r\n")
    length = int([l.split(b":")[1] for l in head.split(b"\r\n") if l.lower().startswith(b"content-length")][0])
    while len(rest) < length: rest += s.recv(65536)
    return int(head.split(b" ")[1]), rest

p, secret, why = launch(14)
check("the link starts and serves on this Mac", secret is not None, why)
if secret is None: sys.exit(1)
s = conn()
code, body = request(s, "GET", "/%s/1/" % secret)
check("phone 1's page is served", code == 200 and b"<html" in body.lower(), "status %s, %d bytes" % (code, len(body)))
if len(sys.argv) > 2: open(sys.argv[2], "wb").write(body)
code, body = request(s, "GET", "/%s/mic.js" % secret)
check("the mic worklet is served on the same connection", code == 200 and len(body) > 100, "status %s" % code)
code, _ = request(s, "GET", "/%s/9/" % secret)
check("a phone number that does not exist is not found", code == 404, "status %s" % code)
code, _ = request(conn(), "GET", "/wrong-secret/1/")
check("a whole request without the secret is not found", code == 404, "status %s" % code)

# A page says hello and has the phone.
code, body = request(s, "POST", "/%s/1/send" % secret, b"", {"X-Session": "pageA"})
j = json.loads(body); check("a hello takes the phone", code == 200 and j["replaced"] is False and j["phone"] == 1, body.decode()[:60])
# Another page sending pictures does not take it: the one that has it keeps it.
junk = bytes([3]) + struct.pack("<IddI", 48000, 0.0, 1000.0, 4) + b"\0" * 8
code, body = request(conn(), "POST", "/%s/1/send" % secret, junk, {"X-Session": "pageB"})
check("another page sending sound is told the phone is taken", json.loads(body)["replaced"] is True)
code, body = request(conn(), "POST", "/%s/1/send" % secret, b"", {"X-Session": "pageB"})
check("its hello takes the phone over (the newest page wins)", json.loads(body)["replaced"] is False)
code, body = request(s, "POST", "/%s/1/send" % secret, b"", {"X-Session": ""})
check("a page with no session name is told the phone is taken", json.loads(body)["replaced"] is True)

# A format, then a picture with nothing in it, then garbage: the link must still answer.
avcc = bytes([1, 0x42, 0x00, 0x1f, 0xff, 0xe1, 0, 4, 0x67, 0x42, 0x00, 0x1f, 1, 0, 2, 0x68, 0xce])
fmt = bytes([1]) + struct.pack("<HHI", 1280, 720, len(avcc)) + avcc
empty_picture = bytes([2, 1]) + struct.pack("<dI", 1000.0, 0)
real_len_lie = bytes([2, 1]) + struct.pack("<dI", 1000.0, 5000) + b"xx"
code, body = request(conn(), "POST", "/%s/1/send" % secret, fmt + empty_picture + real_len_lie + bytes([200, 1, 2, 3]), {"X-Session": "pageB"})
check("a picture with nothing in it and a cut-short batch are answered", code == 200 and json.loads(body)["replaced"] is False)
code, body = request(conn(), "POST", "/%s/1/send" % secret, b"", {"X-Session": "pageB", "Content-Length-X": "1"})
check("the link still answers afterwards", code == 200)
t = conn(); t.sendall(b"POST /%s/1/send HTTP/1.1\r\nContent-Length: -5\r\n\r\n" % secret.encode())
try: got = t.recv(4096)
except Exception: got = b""
check("a negative length is answered as not found", b" 404 " in got, got[:20].decode(errors="replace"))

# A stranger with a huge body: cut off at the first line, long before 16 MB.
t = conn(); sent = 0
t.sendall(b"POST /not-the-secret/1/send HTTP/1.1\r\nContent-Length: 15000000\r\n\r\n")
try:
    t.settimeout(3)
    for _ in range(150):
        t.sendall(b"x" * 100000); sent += 100000; time.sleep(0.005)
except Exception: pass
check("a stranger's 15 MB body is cut off early", sent < 4000000, "%.1f MB taken before the link hung up" % (sent / 1e6))
# The same size from a page that has the secret is taken whole and answered.
t = conn(); big = bytes([3]) + struct.pack("<IddI", 48000, 0.0, 1000.0, 1000000) + b"\0" * 2000000
code, body = request(t, "POST", "/%s/1/send" % secret, big, {"X-Session": "pageB"})
check("a 2 MB batch from the phone that has it is taken", code == 200 and json.loads(body)["replaced"] is False)
# Garbage that is not HTTP at all.
t = conn(); t.sendall(b"\x00\x01\x02 garbage without a line end" * 300)
time.sleep(0.3)
code, _ = request(conn(), "GET", "/%s/1/" % secret)
check("the link survives bytes that are not a request", code == 200)

p.terminate(); p.wait()
time.sleep(0.5)
# Vidlark reopened: a page still sending is taken back, not told to stop.
p, secret2, why = launch(6)
check("the link starts again with the same code", secret2 == secret, why)
code, body = request(conn(), "POST", "/%s/2/send" % secret, junk, {"X-Session": "stillRunning"})
j = json.loads(body)
check("after a reopen, a phone still sending is taken back", j["replaced"] is False and j["phone"] == 2, body.decode()[:80])
check("and is asked for a whole picture at once", j["key"] is True)
# A second copy of the link while the first has the port says so instead of claiming to run.
p2 = subprocess.Popen([BIN, "--phone-test", "1"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
line = p2.stdout.readline().strip(); p2.wait()
check("a second copy on a taken port reports the failure", line.startswith("FAIL "), line[:70] if line.startswith("FAIL") else "claimed to serve")
p.terminate(); p.wait()
print("%d passed, %d failed" % (sum(results), len(results) - sum(results)))
sys.exit(0 if all(results) else 1)
