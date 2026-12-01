import { describe, expect, it } from 'vitest';
import { messageContentToText, narrativeOrRawText, parseMatchupNarrativeResponse } from './llm-output';

describe('messageContentToText', () => {
  it('joins string and text parts and drops other parts', () => {
    expect(
      messageContentToText([
        { type: 'text', text: 'Hello ' },
        'world',
        { type: 'image_url', image_url: 'x' },
        { type: 'text', text: 42 },
      ]),
    ).toBe('Hello world');
  });

  it('returns plain string content unchanged', () => {
    expect(messageContentToText('plain')).toBe('plain');
  });
});

describe('narrativeOrRawText', () => {
  it('reads the narrative from fenced JSON', () => {
    expect(narrativeOrRawText('```json\n{"narrative": "Big week."}\n```')).toBe('Big week.');
  });

  it('falls back to the raw text when the JSON has no string narrative', () => {
    expect(narrativeOrRawText('{"narrative": 7}')).toBe('{"narrative": 7}');
    expect(narrativeOrRawText('Just prose.')).toBe('Just prose.');
  });
});

describe('parseMatchupNarrativeResponse', () => {
  it('parses narrative and metadata, filling defaults for missing fields', () => {
    const parsed = parseMatchupNarrativeResponse(
      '```json\n{"narrative": "Joel won big", "metadata": {"winner": "Joel", "excitementLevel": "high"}}\n```',
    );
    expect(parsed).toEqual({
      narrative: 'Joel won big',
      metadata: { finalScore: 'N/A', winner: 'Joel', excitementLevel: 'high', keyPlayers: [], wordCount: 3 },
    });
  });

  it('keeps the narrative when the metadata is malformed', () => {
    const parsed = parseMatchupNarrativeResponse(
      '{"narrative": "Close one", "metadata": {"excitementLevel": "extreme"}}',
    );
    expect(parsed?.narrative).toBe('Close one');
    expect(parsed?.metadata.excitementLevel).toBeUndefined();
  });

  it('extracts the narrative by hand when the JSON has a raw control character', () => {
    const text = '{\n  "narrative": "Line one\nline two",\n  "metadata": {"finalScore": "100 - 90"}}';
    expect(parseMatchupNarrativeResponse(text)).toEqual({
      narrative: 'Line one\nline two',
      // The metadata slice runs to the last `}` (the outer object's), so it never parses and defaults apply.
      metadata: { finalScore: 'N/A', winner: 'N/A', excitementLevel: undefined, keyPlayers: [], wordCount: 4 },
    });
  });

  it('returns null for JSON without a narrative and for plain prose', () => {
    expect(parseMatchupNarrativeResponse('{"summary": "x"}')).toBeNull();
    expect(parseMatchupNarrativeResponse('No JSON here.')).toBeNull();
  });
});
