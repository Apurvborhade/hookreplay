/** Where a page ended. The id separates events received in the same millisecond. */
export type CursorPosition = { receivedAt: Date; id: string };

const CURSOR_PATTERN = /^(\d{1,15})_([a-f0-9]{24})$/;

export function encodeCursor({ receivedAt, id }: CursorPosition): string {
  return Buffer.from(`${receivedAt.getTime()}_${id}`).toString('base64url');
}

/** Returns null for anything encodeCursor could not have produced. */
export function decodeCursor(cursor: string): CursorPosition | null {
  const match = CURSOR_PATTERN.exec(Buffer.from(cursor, 'base64url').toString('utf8'));
  return match ? { receivedAt: new Date(Number(match[1])), id: match[2]! } : null;
}
