import type { ThemeId } from '../domain/game';
// One fixed visual per theme; questions are still drawn by the game domain.
export const ORNAMENTS: Record<ThemeId, { file: string; label: string }> = {
  childhood: {file:'toy-train.webp',label:'Стеклянный паровозик'},
  self: {file:'toy-snowman.webp',label:'Стеклянный снеговик'},
  relationships: {file:'toy-puppy.webp',label:'Стеклянный щенок'},
  dreams: {file:'toy-tree.webp',label:'Стеклянная ёлка'},
  meanings: {file:'toy-snowflake.webp',label:'Стеклянная снежинка'},
  unexpected: {file:'toy-kitten.webp',label:'Стеклянный котёнок'},
};
