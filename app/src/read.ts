export async function* readChunks(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  let buf = new Uint8Array(0);

  async function take(n: number) {
    while (buf.length < n) {
      const { value, done } = await reader.read();
      if (done) throw new Error('EOF');
      const next = new Uint8Array(buf.length + value.length);
      next.set(buf);
      next.set(value, buf.length);
      buf = next;
    }
    const out = buf.slice(0, n);
    buf = buf.slice(n);
    return out;
  }

  while (true) {
    const len = new DataView((await take(4)).buffer).getUint32(0);
    yield await take(len);
  }
}
