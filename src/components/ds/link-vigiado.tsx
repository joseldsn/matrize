// O next/link com a vigia de use-transicao-vigiada.ts, usado em todo link interno. Como não tem
// estado, serve tanto em componente do servidor quanto do cliente.
import Link from "next/link";
import type { ComponentProps } from "react";

import { VigiaDoLink } from "./vigia-do-link";

export function LinkVigiado({ children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <VigiaDoLink />
    </Link>
  );
}
