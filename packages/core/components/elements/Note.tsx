import type { PropsWithChildren } from 'react'
import './Note.styles.css'

type NoteProps = PropsWithChildren<{ 'aria-label'?: string }>

const Note = ({ children, 'aria-label': label }: NoteProps) => (
  <div className='cove-note' role='note' aria-label={label}>
    {children}
  </div>
)

export default Note
