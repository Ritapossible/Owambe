import { StyleSheet } from 'react-native'

export const appStyles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderColor: '#d1d1d1',
    borderRadius: 2,
    borderWidth: 1,
    elevation: 1,
    padding: 4,
  },
  screen: {
    flex: 1,
    gap: 16,
    paddingHorizontal: 8,
  },
  stack: {
    gap: 8,
  },
  textDanger: {
    color: '#b3261e',
  },
  textSuccess: {
    color: '#1b6b30',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
  },
})

/** Owambe's look: party gold on deep aso-ebi purple. */
export const colors = {
  gold: '#F2B705',
  goldDeep: '#C98F00',
  purple: '#3B0A57',
  purpleSoft: '#5B2A7A',
  cream: '#FFF8E7',
  ink: '#1E1024',
  muted: '#6E5B78',
  danger: '#B3261E',
  success: '#1B6B30',
}

export const theme = StyleSheet.create({
  screen: { backgroundColor: colors.cream, flex: 1 },
  scroll: { gap: 16, padding: 20, paddingBottom: 40 },
  hero: { color: colors.purple, fontSize: 40, fontWeight: '900', letterSpacing: -1 },
  title: { color: colors.purple, fontSize: 24, fontWeight: '800' },
  body: { color: colors.ink, fontSize: 16, lineHeight: 22 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  link: { color: colors.purpleSoft, textDecorationLine: 'underline' },
  danger: { color: colors.danger, fontSize: 14 },
  card: { backgroundColor: '#ffffff', borderColor: '#EADFC4', borderRadius: 16, borderWidth: 1, gap: 8, padding: 16 },
  bigNumber: { color: colors.purple, fontSize: 48, fontVariant: ['tabular-nums'], fontWeight: '900' },
  button: {
    alignItems: 'center',
    backgroundColor: colors.purple,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  buttonText: { color: colors.cream, fontSize: 17, fontWeight: '800' },
  buttonGold: { backgroundColor: colors.gold },
  buttonGoldText: { color: colors.ink },
  buttonQuiet: { backgroundColor: 'transparent', borderColor: colors.purple, borderWidth: 1.5 },
  buttonQuietText: { color: colors.purple },
  buttonDisabled: { opacity: 0.45 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderColor: colors.purple, borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { backgroundColor: colors.purple },
  chipText: { color: colors.purple, fontWeight: '700' },
  chipTextOn: { color: colors.cream },
  input: {
    backgroundColor: '#ffffff',
    borderColor: '#D9CBA8',
    borderRadius: 12,
    borderWidth: 1,
    fontSize: 17,
    padding: 14,
  },
})
