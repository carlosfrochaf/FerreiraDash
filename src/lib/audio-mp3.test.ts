import { describe, expect, it } from "vitest";
import { codificarMp3, ehAudio, ehMp3, nomeMp3, para16Bits } from "./audio-mp3";

describe("áudio", () => {
  it("reconhece áudio pelo tipo ou pela extensão", () => {
    expect(ehAudio({ name: "WhatsApp Ptt.ogg", type: "video/ogg" })).toBe(true);
    expect(ehAudio({ name: "a.opus", type: "" })).toBe(true);
    expect(ehAudio({ name: "x", type: "audio/ogg" })).toBe(true);
    expect(ehAudio({ name: "a.pdf", type: "application/pdf" })).toBe(false);
    expect(ehMp3({ name: "a.mp3", type: "" })).toBe(true);
    expect(ehMp3({ name: "a.ogg", type: "audio/ogg" })).toBe(false);
  });
  it("troca a extensão", () => expect(nomeMp3("WhatsApp Ptt 11.35.43.ogg")).toBe("WhatsApp Ptt 11.35.43.mp3"));
  it("não estoura o volume", () => expect([...para16Bits(new Float32Array([0, 1, -1, 2]))]).toEqual([0, 32767, -32768, 32767]));
  it("gera MP3 de verdade, com a duração certa", async () => {
    const um = new Float32Array(48000).map((_, i) => Math.sin(i / 10) / 2); // 2 segundos
    const partes = await codificarMp3(para16Bits(um));
    const total = partes.reduce((s, p) => s + p.length, 0);
    expect(partes[0][0]).toBe(0xff);
    expect(partes[0][1] & 0xe0).toBe(0xe0);
    expect(total / 6000).toBeGreaterThan(1.9); // 48 kbps = 6000 bytes por segundo
    expect(total / 6000).toBeLessThan(2.3);
  });
});
