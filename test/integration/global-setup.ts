import { iniciar } from './pg-local';

export default function globalSetup(): void {
  iniciar();
}
