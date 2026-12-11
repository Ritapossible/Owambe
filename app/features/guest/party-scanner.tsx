import { useRef, useState } from 'react'
import { Text, TextInput, View, ViewStyle } from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { parsePartyCode, PartyCode } from '@owambe/core'
import { Button, Card, Eyebrow, Icon, Notice, ScreenTitle } from '@/components/owambe-ui'
import { colors, fonts, placeholderColor, radius, space, theme } from '@/constants/app-styles'

/** Scan the celebrant's QR code, or paste the code (handy on an emulator). */
export function PartyScanner({ onCode }: { onCode: (code: PartyCode) => void }) {
  const [permission, requestPermission] = useCameraPermissions()
  const [pasted, setPasted] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const done = useRef(false)

  function accept(text: string) {
    if (done.current) return
    const code = parsePartyCode(text.trim())
    if (!code) {
      setMessage('That isn’t an Owambe party code.')
      return
    }
    done.current = true
    onCode(code)
  }

  return (
    <>
      <ScreenTitle
        body="Ask the celebrant to open Owambe and show you their code."
        eyebrow="Guest"
        title="Scan the party code"
      />
      {permission?.granted ? (
        <View style={frame}>
          <CameraView
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            facing="back"
            onBarcodeScanned={({ data }) => accept(data)}
            style={{ flex: 1 }}
          />
          <View pointerEvents="none" style={viewfinder} />
        </View>
      ) : (
        <View style={[frame, { alignItems: 'center', gap: space.lg, justifyContent: 'center', padding: space.xl }]}>
          <Icon color={colors.gold} name="camera" size={40} />
          <Text style={[theme.body, { textAlign: 'center' }]}>Owambe only uses the camera to read the party code.</Text>
          <Button icon="camera" onPress={() => void requestPermission()} title="Use the camera to scan" />
        </View>
      )}
      <Card>
        <Eyebrow color={colors.muted}>Or paste the code</Eyebrow>
        <TextInput
          accessibilityLabel="Party code"
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setPasted}
          placeholder="owambe:1?to=…"
          placeholderTextColor={placeholderColor}
          style={[theme.input, { fontFamily: fonts.mono, fontSize: 14 }]}
          value={pasted}
        />
        <Button disabled={!pasted.trim()} kind="quiet" onPress={() => accept(pasted)} title="Join with this code" />
      </Card>
      {message ? <Notice tone="danger">{message}</Notice> : null}
    </>
  )
}

const frame: ViewStyle = {
  aspectRatio: 1,
  backgroundColor: colors.surface,
  borderColor: colors.line,
  borderRadius: radius.lg,
  borderWidth: 1,
  overflow: 'hidden',
}

/** Gold corners-style outline over the camera, so it reads as a scanner. */
const viewfinder: ViewStyle = {
  borderColor: colors.gold,
  borderRadius: radius.md,
  borderWidth: 2,
  bottom: '18%',
  left: '18%',
  opacity: 0.9,
  position: 'absolute',
  right: '18%',
  top: '18%',
}
