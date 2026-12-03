// This catalogue photograph is individually licensed. The store's other photos are independent.
const royal = {
  product:'https://store.wikimedia.org/products/royal-wikipedia-globe-t-shirt-with-wikipedia-written-in-multiple-languages',
  file:'/media/licensed/globe-royal.jpg',
  source:'https://commons.wikimedia.org/wiki/File:GlobeTeeRoyal.jpg',
  author:'Daniel Furon / Wikimedia Foundation',license:'CC BY-SA 3.0',
  terms:'https://creativecommons.org/licenses/by-sa/3.0/',
};
export function licensedProduct(url?:string){return url===royal.product?royal:undefined;}
