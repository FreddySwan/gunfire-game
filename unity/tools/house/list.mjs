// What the houses take from Poly Haven. Used by pieces.mjs, pieces.py and bake.ts.
/** Pictures: one material, or four that share one. */
export const ATLAS = {
  house0: ['modular_urban_apartments_facade_objects'],
  house1: ['modular_urban_apartments_facade_trim_01', 'modular_urban_apartments_facade_trim_02', 'modular_factory_facade_trim_01', 'modular_factory_facade_garage'],
  house2: ['modular_factory_facade_windows', 'modular_factory_facade_brick_doors', 'modular_fire_escape_01', 'modular_fire_escape_02'],
  furn0: ['Sofa_01', 'vintage_day_bed', 'painted_wooden_cabinet', 'dining_table'],
  furn1: ['painted_wooden_chair_02', 'painted_wooden_table', 'electric_stove', 'Television_01'],
  furn2: ['wooden_bookshelf_worn', 'metal_office_desk', 'SchoolChair_01', 'chinese_cabinet'],
  furn3: ['sofa_02', 'GothicBed_01', 'ClassicNightstand_01', 'old_bed_frame'],
};
/** Parts of fronts: name of the node, triangles close by, and where the wall lies in it. */
export const FACADE = {
  modular_urban_apartments_facade: { sash: ['window_centered_small_02', 420], plain: ['window_centered_small_03', 260], twin: ['window_centered_large_02', 560], door: ['door_centered_small_01', 620], leaf: ['door_centered_small_02', 420], gate: ['door_centered_large_01', 700], crown: ['crown_standard_standard_01', 230], foot: ['base_standard_01', 8] },
  modular_factory_facade: { panes: ['window_centered_medium_01', 420], arch: ['window_centered_medium_02', 420], band: ['window_centered_large_01', 520], steel: ['door_centered_small_01', 420], double: ['door_centered_large_01', 420], edge: ['crown_standard_standard_01', 32], belt: ['cornice01_standard_standard_01', 48], roller: ['door_garage_centered_01', 420] },
  modular_fire_escape: { landing: ['modular_fire_escape_platform_middle', 420, -0.76], rails: ['modular_fire_escape_railing_middle', 420, -0.76], rungs: ['modular_fire_escape_ladder_bottom', 200, 0.6] },
};
/** Furniture: model and triangles close by. */
export const GOODS = {
  sofa: ['Sofa_01', 750], daybed: ['vintage_day_bed', 700], cabinet: ['painted_wooden_cabinet', 420], dining: ['dining_table', 420], chair: ['painted_wooden_chair_02', 320], table: ['painted_wooden_table', 200], stove: ['electric_stove', 620], tv: ['Television_01', 340],
  shelf: ['wooden_bookshelf_worn', 420], desk: ['metal_office_desk', 480], seat: ['SchoolChair_01', 420], hutch: ['chinese_cabinet', 700], couch: ['sofa_02', 620], bed: ['GothicBed_01', 1000], stand: ['ClassicNightstand_01', 300], cot: ['old_bed_frame', 900],
};
