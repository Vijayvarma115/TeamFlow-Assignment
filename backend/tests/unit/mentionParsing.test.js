import { describe, it, expect } from '@jest/globals';
import { parseMentions } from '../../src/modules/comments/service.js';

const ID_A = '11111111-1111-1111-1111-111111111111';
const ID_B = '22222222-2222-2222-2222-222222222222';

describe('Mention token parsing — @[Display Name](userId) (Engineering Spec §3)', () => {
  it('extracts a single mention', () => {
    expect(parseMentions(`Hey @[Ben Ortiz](${ID_A}) can you look at this?`)).toEqual([ID_A]);
  });

  it('extracts multiple distinct mentions in order of first appearance', () => {
    expect(parseMentions(`cc @[Ben Ortiz](${ID_A}) and @[Cara Singh](${ID_B})`)).toEqual([ID_A, ID_B]);
  });

  it('de-duplicates the same user mentioned twice', () => {
    expect(parseMentions(`@[Ben Ortiz](${ID_A}) ping @[Ben Ortiz](${ID_A}) again`)).toEqual([ID_A]);
  });

  it('returns an empty array when there are no mentions', () => {
    expect(parseMentions('Just a normal comment with no mentions.')).toEqual([]);
  });

  it('ignores an @name that is not in the token format (no bracket/paren pair)', () => {
    expect(parseMentions('Talk to @BenOrtiz about this.')).toEqual([]);
  });

  it('ignores a bracketed name with a non-UUID payload', () => {
    expect(parseMentions('@[Ben Ortiz](not-a-uuid)')).toEqual([]);
  });
});
