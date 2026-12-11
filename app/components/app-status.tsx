import { Notice } from '@/components/owambe-ui'

export type AppStatusProps = {
  description: string
  status: 'danger' | 'success'
  title: string
}

export function AppStatus({ description, status, title }: AppStatusProps) {
  return (
    <Notice tone={status}>
      {title}: {description}
    </Notice>
  )
}
