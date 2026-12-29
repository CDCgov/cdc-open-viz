import Icon from '../../ui/Icon'
import Button from '../../elements/Button'

import DOMPurify from 'dompurify'
import React, { useCallback, useEffect, useRef, useState } from 'react'

import './Alert.styles.css'

type AlertProps = {
  // type of alert for styling the alert box
  type?: 'success' | 'danger' | 'info'
  colors?: Pick<React.CSSProperties, 'backgroundColor' | 'borderColor' | 'color'>
  // message to display in the alert box
  message?: React.ReactNode
  // size of the icon in the alert box
  iconSize?: number
  // heading for the alert box
  heading?: string
  // dismiss function
  onDismiss?: () => void
  // make the alert dismiss on it's own
  autoDismiss?: boolean
  // set seconds until autoDismiss, default is 5 seconds
  secondsBeforeDismiss?: number
  // provide option for non dismissable alert
  showCloseButton?: boolean
}

const Alert: React.FC<AlertProps> = ({
  type = 'info',
  colors,
  message = '',
  iconSize = 21,
  heading,
  onDismiss,
  autoDismiss,
  secondsBeforeDismiss = 5,
  showCloseButton = true
}) => {
  const [dismissed, setDismissed] = useState(false)
  const didDismiss = useRef(false)
  const onDismissRef = useRef(onDismiss)

  useEffect(() => {
    onDismissRef.current = onDismiss
  }, [onDismiss])

  const dismiss = useCallback(() => {
    if (didDismiss.current) return
    didDismiss.current = true
    setDismissed(true)
    onDismissRef.current?.()
  }, [])

  useEffect(() => {
    if (!autoDismiss || dismissed) return
    const timeout = setTimeout(dismiss, secondsBeforeDismiss * 1000)
    return () => clearTimeout(timeout)
  }, [autoDismiss, dismissed, dismiss, secondsBeforeDismiss])

  if (dismissed) return null

  return (
    <div className={`cove-alert alert alert-${type} p-1 d-flex`} role='alert' style={colors}>
      <div className='cove-alert__content d-flex'>
        <Icon
          display={type === 'success' ? 'check' : type === 'danger' ? 'warningCircle' : 'info'}
          size={iconSize}
          aria-hidden='true'
        />
        <div className='cove-alert__text'>
          {heading && <h4 className='alert-heading'>{heading}</h4>}
          {typeof message === 'string' ? (
            <span dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(message) }} />
          ) : (
            <div className='alert-message'>{message}</div>
          )}
        </div>
      </div>
      {showCloseButton && (
        <Button
          type='button'
          variant='link'
          size='sm'
          flexCenter
          className='cove-alert__close'
          aria-label='Dismiss alert'
          onClick={dismiss}
        >
          <Icon display='close' size={14} aria-hidden='true' />
        </Button>
      )}
    </div>
  )
}

export default Alert
