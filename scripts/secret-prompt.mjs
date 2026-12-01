import { StringDecoder } from 'node:string_decoder';

export function readHiddenInput(input, output, prompt = 'Password: ') {
  if (!input?.isTTY || typeof input.setRawMode !== 'function') {
    return Promise.reject(new Error('A masked password prompt requires an interactive terminal; set ADMIN_PASSWORD for non-interactive use.'));
  }

  return new Promise((resolve, reject) => {
    const decoder = new StringDecoder('utf8');
    const wasRaw = Boolean(input.isRaw);
    let value = '';
    let settled = false;
    let escapeState = 0;

    const cleanup = () => {
      input.removeListener('data', onData);
      try { input.setRawMode(wasRaw); } catch {}
      input.pause?.();
      output.write('\\n');
    };
    const finish = error => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve(value);
    };
    const onData = chunk => {
      for (const character of decoder.write(chunk)) {
        if (escapeState === 1) { escapeState = character === '[' ? 2 : 0; continue; }
        if (escapeState === 2) { if (character >= '@' && character <= '~') escapeState = 0; continue; }
        if (character === '\\u001b') { escapeState = 1; continue; }
        if (character === '\\u0003' || character === '\\u0004') { finish(new Error('Password prompt cancelled.')); return; }
        if (character === '\\r' || character === '\\n') { finish(); return; }
        if (character === '\\u007f' || character === '\\b') {
          const characters = Array.from(value);
          if (characters.length) { characters.pop(); value = characters.join(''); output.write('\\b \\b'); }
          continue;
        }
        if (character >= ' ') { value += character; output.write('*'); }
      }
    };

    try {
      output.write(prompt);
      input.setRawMode(true);
      input.on('data', onData);
      input.resume();
    } catch (error) {
      finish(error);
    }
  });
}
