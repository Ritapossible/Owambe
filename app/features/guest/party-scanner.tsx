import { useRef, useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { parsePartyCode, PartyCode } from '@owambe/core'
import { Button } from '@/components/owambe-ui'
import { theme } from '@/constants/app-styles'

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
    <View style={theme.scroll}>
      <Text style={theme.title}>Scan the party code</Text>
      <Text style={theme.body}>Ask the celebrant to open Owambe and show you their code.</Text>
      {permission?.granted ? (
        <View style={{ aspectRatio: 1, borderRadius: 16, overflow: 'hidden' }}>
          <CameraView
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            facing="back"
            onBarcodeScanned={({ data }) => accept(data)}
            style={{ flex: 1 }}
          />
        </View>
      ) : (
        <Button onPress={() => void requestPermission()} title="Use the camera to scan" />
      )}
      <Text style={theme.muted}>Or paste the code:</Text>
      <TextInput
        accessibilityLabel="Party code"
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={setPasted}
        placeholder="owambe:1?to=…"
        style={theme.input}
        value={pasted}
      />
      <Button disabled={!pasted.trim()} kind="quiet" onPress={() => accept(pasted)} title="Join with this code" />
      {message ? <Text style={theme.danger}>{message}</Text> : null}
    </View>
  )
}
