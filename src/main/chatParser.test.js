const { parseChat } = require('./chatParser');

describe('chatParser', () => {

  it('should return an empty array for empty content', () => {
    const content = '';
    expect(parseChat(content)).toEqual([]);
  });

  it('should parse a simple text message with 24h format', () => {
    const content = '14/09/2025, 14:05 - John Doe: Hello World';
    const result = parseChat(content);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      sender: 'John Doe',
      text: 'Hello World',
      messageType: 'text',
    });
    const date = new Date(result[0].timestamp * 1000);
    expect(date.getUTCFullYear()).toBe(2025);
    expect(date.getUTCMonth()).toBe(8); // 0-indexed
    expect(date.getUTCDate()).toBe(14);
    expect(date.getUTCHours()).toBe(14);
    expect(date.getUTCMinutes()).toBe(5);
  });

  it('should parse a simple text message with 12h format (p. m.)', () => {
    const content = '29/5/2025, 7:36 p. m. - User Name: Test message';
    const result = parseChat(content);
    expect(result).toHaveLength(1);
    const date = new Date(result[0].timestamp * 1000);
    expect(date.getUTCHours()).toBe(19); // 7 PM
    expect(date.getUTCMinutes()).toBe(36);
  });

  it('should parse a simple text message with 12h format (a. m.)', () => {
    const content = '30/5/2025, 6:42 a. m. - Another User: Good morning';
    const result = parseChat(content);
    expect(result).toHaveLength(1);
    const date = new Date(result[0].timestamp * 1000);
    expect(date.getUTCHours()).toBe(6);
    expect(date.getUTCMinutes()).toBe(42);
  });

  it('should handle multiline messages correctly', () => {
    const content = '10/6/2025, 6:26 p. m. - Mi Reina Linda: Papá\nCebolla\nTomate\nLimón';
    const result = parseChat(content);
    expect(result).toHaveLength(1);
    expect(result[0].text).toBe('Papá\nCebolla\nTomate\nLimón');
  });

  it('should parse a system message', () => {
    const content = '29/5/2025, 7:42 p. m. - Los mensajes y las llamadas están cifrados de extremo a extremo.';
    const result = parseChat(content);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      sender: null,
      text: 'Los mensajes y las llamadas están cifrados de extremo a extremo.',
      messageType: 'system',
    });
  });

  it('should parse a media message (image) without a caption', () => {
    const content = '31/5/2025, 9:29 p. m. - Mi Reina Linda: ‎STK-20250531-WA0012.webp (archivo adjunto)';
    const result = parseChat(content);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      sender: 'Mi Reina Linda',
      text: '',
      messageType: 'media',
      attachment: {
        filename: 'STK-20250531-WA0012.webp',
      },
    });
  });

  it('should parse a media message (video) with a multiline caption', () => {
    const content = '10/6/2025, 5:36 a. m. - Mi Reina Linda: ‎VID-20250610-WA0003.mp4 (archivo adjunto)\nTE AMO INFINITAMENTE';
    const result = parseChat(content);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      sender: 'Mi Reina Linda',
      text: 'TE AMO INFINITAMENTE',
      messageType: 'media',
      attachment: {
        filename: 'VID-20250610-WA0003.mp4',
      },
    });
  });

  it('should parse a document message with a duplicate filename in the text', () => {
    const content = '12/6/2025, 10:27 p. m. - Jair Isaac Liñan: ‎HV_JAIRISAACLINAN.pdf (archivo adjunto)\nHV_JAIRISAACLINAN.pdf';
    const result = parseChat(content);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      sender: 'Jair Isaac Liñan',
      text: 'HV_JAIRISAACLINAN.pdf',
      messageType: 'media',
      attachment: {
        filename: 'HV_JAIRISAACLINAN.pdf',
      },
    });
  });

  it('should correctly parse a full chat with mixed message types', () => {
    const content = `
29/5/2025, 7:36 p. m. - Mi Reina Linda: ‎VID-20250529-WA0019.mp4 (archivo adjunto)
💗
29/5/2025, 9:16 p. m. - Jair Isaac Liñan: 😘😘😘😘
30/5/2025, 6:42 a. m. - Mi Reina Linda: https://lecturapublicadelabiblia.org/audio-biblia/
31/5/2025, 12:16 p. m. - Mi Reina Linda: ‎IMG-20250531-WA0002.jpg (archivo adjunto)
Listo mi Amor lindo
`;
    const result = parseChat(content);
    expect(result).toHaveLength(4);

    // Video with caption
    expect(result[0].sender).toBe('Mi Reina Linda');
    expect(result[0].text).toBe('💗');
    expect(result[0].messageType).toBe('media');
    expect(result[0].attachment.filename).toBe('VID-20250529-WA0019.mp4');

    // Simple message
    expect(result[1].sender).toBe('Jair Isaac Liñan');
    expect(result[1].text).toBe('😘😘😘😘');

    // Link message
    expect(result[2].sender).toBe('Mi Reina Linda');
    expect(result[2].text).toBe('https://lecturapublicadelabiblia.org/audio-biblia/');

    // Image with caption
    expect(result[3].sender).toBe('Mi Reina Linda');
    expect(result[3].text).toBe('Listo mi Amor lindo');
    expect(result[3].messageType).toBe('media');
    expect(result[3].attachment.filename).toBe('IMG-20250531-WA0002.jpg');
  });
});