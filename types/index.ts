// types/index.ts
export interface Product {
  id: string;
  name: string;      // Ej: Whisky Black Label
  price: number;     // Ej: 250.00
  stock: number;     // Ej: 15
  category: string;  // Ej: Whiskies, Vinos, Vodkas
  image?: string;    // URL de la imagen (opcional)
}