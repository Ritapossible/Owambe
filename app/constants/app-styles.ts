import { StyleSheet } from 'react-native'

/**
 * Owambe's design system: the same palette and type as the logo and the landing page
 * (proxy/public/index.html). Party-night purple, naira-note gold, cream paper.
 *
 * Fonts are embedded at build time by the expo-font plugin (app.json), so each weight is its own
 * family. Never pair a custom fontFamily with fontWeight: Android would fall back to the system font.
 */
export const colors = {
  night: '#1A0826',
  surface: '#251036',
  surfaceHigh: '#32184A',
  line: 'rgba(255,248,231,0.10)',
  lineStrong: 'rgba(255,248,231,0.24)',
  cream: '#FFF8E7',
  paper: '#F6EEDB',
  text: '#FFF8E7',
  textSoft: '#DCCFE6',
  muted: '#A994B9',
  gold: '#F2B705',
  goldDeep: '#C98F00',
  goldSoft: 'rgba(242,183,5,0.14)',
  purple: '#3B0A57',
  purpleSoft: '#5B2A7A',
  ink: '#1E1024',
  inkMuted: '#6E5B78',
  green: '#3FA66B',
  greenSoft: 'rgba(63,166,107,0.16)',
  danger: '#FF8A7A',
  dangerSoft: 'rgba(255,138,122,0.12)',
  dangerInk: '#B3261E',
  // Note colours, as on the landing page and the falling notes.
  note200: '#1F6F8B',
  note500: '#2E7D4F',
  note1000: '#6B2D8C',
}

export const fonts = {
  display: 'Bricolage-ExtraBold',
  bold: 'Bricolage-Bold',
  medium: 'Bricolage-Medium',
  regular: 'Bricolage-Regular',
  mono: 'JetBrainsMono-Medium',
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 }
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 }

/** Placeholder text colour for inputs on the dark surfaces. */
export const placeholderColor = colors.muted

export const theme = StyleSheet.create({
  screen: { backgroundColor: colors.night, flex: 1 },
  scroll: { gap: space.lg, padding: space.xl, paddingBottom: 48 },

  // Type scale
  hero: { color: colors.text, fontFamily: fonts.display, fontSize: 42, letterSpacing: -1.4, lineHeight: 44 },
  title: { color: colors.text, fontFamily: fonts.display, fontSize: 28, letterSpacing: -0.6, lineHeight: 33 },
  heading: { color: colors.text, fontFamily: fonts.bold, fontSize: 19, lineHeight: 25 },
  body: { color: colors.textSoft, fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  strong: { color: colors.text, fontFamily: fonts.bold, fontSize: 16, lineHeight: 23 },
  muted: { color: colors.muted, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  eyebrow: {
    color: colors.gold,
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
  mono: { color: colors.muted, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.3 },
  link: { color: colors.gold, fontFamily: fonts.medium, textDecorationLine: 'underline' },
  danger: { color: colors.danger, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  bigNumber: {
    color: colors.gold,
    fontFamily: fonts.display,
    fontSize: 52,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1.5,
    lineHeight: 58,
  },

  // Surfaces
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: space.md,
    padding: space.xl,
  },
  paperCard: {
    alignItems: 'center',
    backgroundColor: colors.cream,
    borderRadius: radius.lg,
    gap: space.md,
    padding: space.xl,
  },
  divider: { backgroundColor: colors.line, height: 1 },
  row: { alignItems: 'center', flexDirection: 'row', gap: space.sm, justifyContent: 'space-between' },

  // Buttons
  button: {
    alignItems: 'center',
    backgroundColor: colors.cream,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: space.sm,
    justifyContent: 'center',
    minHeight: 56,
    paddingHorizontal: space.xl,
  },
  buttonText: { color: colors.ink, fontFamily: fonts.bold, fontSize: 17 },
  buttonGold: { backgroundColor: colors.gold },
  buttonGoldText: { color: colors.ink },
  buttonQuiet: { backgroundColor: 'transparent', borderColor: colors.lineStrong, borderWidth: 1.5 },
  buttonQuietText: { color: colors.text },
  buttonPressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  buttonDisabled: { opacity: 0.4 },

  // Choices
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    backgroundColor: colors.surfaceHigh,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: space.lg,
    paddingVertical: 10,
  },
  chipOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { color: colors.text, fontFamily: fonts.bold, fontSize: 15 },
  chipTextOn: { color: colors.ink },

  input: {
    backgroundColor: colors.surfaceHigh,
    borderColor: colors.line,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    fontFamily: fonts.medium,
    fontSize: 17,
    minHeight: 56,
    paddingHorizontal: space.lg,
  },
})

/**
 * The "Wallet and network check" screen: a developer page from the Solana Mobile template, kept
 * light on paper so its stock controls stay readable.
 */
export const appStyles = StyleSheet.create({
  card: {
    backgroundColor: colors.cream,
    borderColor: '#E4D6B8',
    borderRadius: radius.md,
    borderWidth: 1,
    gap: space.xs,
    padding: space.md,
  },
  screen: { backgroundColor: colors.paper, flex: 1, gap: space.lg, padding: space.lg },
  stack: { gap: space.sm },
  textDanger: { color: colors.dangerInk },
  textSuccess: { color: colors.note500 },
  title: { color: colors.purple, fontFamily: fonts.display, fontSize: 22 },
})
