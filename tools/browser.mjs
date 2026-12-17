// Use the local stable Chrome channel on macOS, Linux and Windows. CI may override the binary.
export const browserOptions = {
  channel: 'chrome',
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
  headless: true,
  args: ['--ignore-gpu-blocklist'],
};
