export function makePack(
  input: File,
  config: {
    PACK_NAME: string;
    OPACITY: number;
    SPAWN_ANIMATION_ENABLED: boolean;
    COMPRESSION_LEVEL: number;
  },
): Promise<{
  pack: File;
  materials: { itemName: string; translatedName: string; count: number }[];
}>;
