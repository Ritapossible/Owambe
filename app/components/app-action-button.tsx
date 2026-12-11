import { useState } from 'react'
import { View } from 'react-native'
import { AppStatus, AppStatusProps } from '@/components/app-status'
import { Button, IconName } from '@/components/owambe-ui'
import { space } from '@/constants/app-styles'
import { formatError } from '@/utils/format-error'

/**
 * A button that runs an async action, keeps it from floating as an unhandled rejection, shows a
 * spinner while in flight, and reports the outcome under itself.
 */
export function AppActionButton({
  disabled,
  icon,
  kind = 'quiet',
  onPress,
  title,
}: {
  disabled?: boolean
  icon?: IconName
  kind?: 'primary' | 'gold' | 'quiet'
  onPress: () => Promise<AppStatusProps | void>
  title: string
}) {
  const [isLoading, setIsLoading] = useState(false)
  const [status, setStatus] = useState<AppStatusProps | null>(null)

  async function submit() {
    if (isLoading) {
      return
    }
    setIsLoading(true)
    setStatus(null)
    try {
      setStatus((await onPress()) ?? null)
    } catch (error) {
      setStatus({ description: formatError(error), status: 'danger', title: `${title} failed` })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <View style={{ gap: space.sm }}>
      <Button
        busy={isLoading}
        disabled={disabled}
        icon={icon}
        kind={kind}
        onPress={() => void submit()}
        title={title}
      />
      {status ? <AppStatus {...status} /> : null}
    </View>
  )
}
