// Everything we make, in the order shown on the front page.
//   key:     the product's name in app/language.js ("tables" is "Work tables")
//   one:     its name for one of them, for products without a 3D designer
//   design:  the 3D template (templates/...), if it has one; otherwise customers describe it
//   picture: its picture in assets/products
//   words:   other words people search for it with, in English and Chinese.
//            Spelling mistakes are found anyway (app/search.js), so list real words only.

FabShop.catalog = [
  { key: "tables", design: "work-table", picture: "work-table.jpg",
    words: "work table prep table workbench bench counter station stand 工作台 工作檯 操作台 桌子 台面" },
  { key: "sinks", design: "sink", picture: "sink.jpg",
    words: "kitchen sink compartment sink bowl basin wash tub drainboard 水槽 水池 洗手盆 洗碗槽 星盆" },
  { key: "shelves", design: "shelf", picture: "shelf.jpg",
    words: "shelf shelves shelving rack storage wire 货架 貨架 架子 层架 置物架" },
  { key: "ducts", design: "air-duct", picture: "air-duct.jpg",
    words: "air duct ductwork hvac vent ventilation exhaust pipe elbow 风管 風管 通风管 管道" },
  { key: "tanks", design: "water-tank", picture: "water-tank.jpg",
    words: "water tank steamer tank reservoir 水箱 蒸炉 蒸爐 水缸" },
  // "one" too: a cabinet described in words before the 3D designer stays on the quote list
  { key: "cabinets", design: "cabinet", one: "cabinetOne", picture: "cabinet.jpg",
    words: "cabinet cupboard storage locker door doors 橱柜 櫥櫃 柜子 櫃子 储物柜" },
  { key: "hoods", one: "hoodOne", picture: "kitchen-hood.jpg",
    words: "kitchen hood range hood exhaust hood canopy vent fan 抽油烟机 抽油煙機 烟罩 煙罩 排烟" },
  { key: "handrails", one: "handrailOne", picture: "handrail.jpg",
    words: "handrail railing rail guard guardrail banister stair stairs 扶手 栏杆 欄杆" },
  // Anything else: described in words
  { key: "other", one: "otherOne", picture: "", words: "" },
];

FabShop.catalog.byKey = (key) => FabShop.catalog.find((item) => item.key === key);
FabShop.catalog.byDesign = (id) => FabShop.catalog.find((item) => item.design === id);
