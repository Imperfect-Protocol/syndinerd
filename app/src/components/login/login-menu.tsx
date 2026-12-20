import type { ReactNode } from "react";

export interface LoginMenuOption {
  key: string;
  label: ReactNode;
  meta?: ReactNode;
  onSelect: () => void;
}

/** Dropdown menu shared by the login dialog's player, seed and code fields. */
export function LoginMenu({
  options,
  onMouseDown,
}: {
  options: LoginMenuOption[];
  onMouseDown?: () => void;
}) {
  return (
    <div className="login-menu" onMouseDown={onMouseDown}>
      {options.map((option) => (
        <button
          type="button"
          key={option.key}
          className="login-option"
          onMouseDown={(event) => event.preventDefault()}
          onClick={option.onSelect}
        >
          {option.meta ? (
            <>
              <span className="login-option-code">{option.label}</span>
              <span className="login-option-meta">{option.meta}</span>
            </>
          ) : option.label}
        </button>
      ))}
    </div>
  );
}
