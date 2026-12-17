import { darkColors, lightColors } from '../../src/theme/tokens';

const COLOR = /^(#[0-9A-F]{6}|rgba\(\d+,\d+,\d+,(0|1|0?\.\d+)\)|transparent)$/;

describe('theme palettes', () => {
  it('define the same roles in light and dark', () => {
    expect(Object.keys(darkColors).sort()).toEqual(
      Object.keys(lightColors).sort(),
    );
  });

  it('use valid colour values', () => {
    for (const palette of [lightColors, darkColors]) {
      for (const [key, value] of Object.entries(palette)) {
        expect({ key, valid: COLOR.test(value) }).toEqual({ key, valid: true });
      }
    }
  });

  it('keep text on coloured fills white in both modes', () => {
    expect(lightColors.white).toBe('#FFFFFF');
    expect(darkColors.white).toBe('#FFFFFF');
  });

  it('keep the original light surfaces', () => {
    expect(lightColors.surface).toBe('#FFFFFF');
    expect(lightColors.canvas).toBe('#F4F6FA');
    expect(lightColors.inkFill).toBe(lightColors.ink);
  });
});
