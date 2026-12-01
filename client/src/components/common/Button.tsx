'use client';
import { ButtonHTMLAttributes } from 'react';

import { BASE_STYLES, SIZE_STYLES, VARIANT_STYLES, type Size, type Variant } from './buttonStyles';

export { buttonClass } from './buttonStyles';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const Button = ({
  variant = 'primary',
  size = 'md',
  className = '',
  disabled,
  children,
  ...props
}: ButtonProps) => (
  <button
    disabled={disabled}
    className={`
      ${BASE_STYLES}
      disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100
      ${VARIANT_STYLES[variant]}
      ${SIZE_STYLES[size]}
      ${className}
    `}
    {...props}
  >
    {children}
  </button>
);

export default Button;
