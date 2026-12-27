import rawProducts from "./products.json";

export type Category = "Mug" | "Bottle" | "Pack";

export type Product = {
  id: string;
  name: string;
  category: Category;
  price: number;
  images: string[];
};

export const PRODUCTS = rawProducts as unknown as Product[];

export const CATEGORIES: Category[] = ["Mug", "Bottle", "Pack"];
