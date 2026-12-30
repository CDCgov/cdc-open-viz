import type { Column } from '../types/Column'

export const getColumnTooltipPosition = (column?: Pick<Column, 'tooltipPosition'> | null): 'top' | 'bottom' =>
  column?.tooltipPosition === 'top' ? 'top' : 'bottom'
