import { motion } from 'framer-motion';

interface GoogleSignInButtonProps {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}

/**
 * Branded Google / Gmail OAuth button with subtle 3D spring micro-interaction.
 */
export function GoogleSignInButton({
  onClick,
  disabled,
  label = 'Continue with Google (Gmail)',
}: GoogleSignInButtonProps) {
  return (
    <motion.button
      whileHover={{ y: -1, scale: 1.008 }}
      whileTap={{ scale: 0.99 }}
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full py-2.5 px-4 rounded-xl bg-ll-surface-elevated border border-ll-border hover:border-ll-electric/75 shadow-sm flex items-center justify-center gap-2.5 text-sm font-semibold text-ll-navy transition-all disabled:opacity-50"
    >
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#EA4335"
          d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
        />
        <path
          fill="#34A853"
          d="M3.6 7.5l3.2 2.3C7.7 7.9 9.7 6.5 12 6.5c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 8.3 2.5 5.1 4.6 3.6 7.5z"
        />
        <path
          fill="#FBBC05"
          d="M12 21.5c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.3 2.5c1.6 3.2 4.9 5.3 8.9 5.3z"
        />
        <path
          fill="#4285F4"
          d="M20.9 10.6H12v3.5h5.4c-.3 1.4-1.1 2.5-2 3.2l2.9 2.4c1.7-1.6 2.8-3.9 2.8-6.7 0-.8-.1-1.6-.2-2.4z"
        />
      </svg>
      <span>{label}</span>
    </motion.button>
  );
}
