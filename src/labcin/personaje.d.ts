export type LabcinApi = {
  saludar: () => Promise<void>;
  reir: () => Promise<void>;
  romper: (sinSaludo?: boolean) => Promise<void>;
  caminar: (ms: number) => Promise<void>;
  colgar: () => void;
  soltar: () => void;
  quieto: () => boolean;
  festejar: () => Promise<void>;
  hablar: () => void;
  ocupado: () => boolean;
};
export function montarLabcin(cont: HTMLElement, opciones?: { alTocar?: () => void }): LabcinApi;
