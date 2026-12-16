interface Host {
  mobileAudio?: { source(path: string): string | null | Promise<string | null>; stop(): void };
  mobileUI?: { mount(): void; setupRomajiPad(input: HTMLInputElement | HTMLTextAreaElement): void };
}

export function createPlatform(host: Host) {
  const { mobileAudio, mobileUI } = host;
  return {
    mobile: Boolean(mobileUI),
    source: (url: string) => mobileAudio ? mobileAudio.source(url.split("?")[0]) : url,
    stop: () => mobileAudio?.stop(),
    mount: () => mobileUI?.mount(),
    setupRomajiPad: (input: HTMLInputElement | HTMLTextAreaElement) => mobileUI?.setupRomajiPad(input),
  };
}
