import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../admin-core.js');

describe('admin-catalog: descuentos, filtros y estadísticas', () => {
  it('calcula precio de oferta y porcentaje de descuento con enteros válidos', () => {
    const r1 = core.computeSaleFromPercent('40000', '25');
    assert.equal(r1.valid, true);
    assert.equal(r1.salePrice, 30000);
    assert.equal(r1.savings, 10000);

    const r2 = core.computePercentFromSale('40000', '30000');
    assert.equal(r2.valid, true);
    assert.equal(r2.discountPercent, 25);
  });

  it('marca vacío cuando se limpia el campo y rechaza decimales o valores fuera de rango', () => {
    assert.equal(core.computePercentFromSale('40000', '').empty, true);
    assert.equal(core.computeSaleFromPercent('40000', '12.5').valid, false);
    assert.equal(core.computePercentFromSale('20000', '25000').valid, false);
    assert.equal(core.computeSaleFromPercent('', '20').valid, false);
  });

  it('filtra y calcula estadísticas del catálogo', () => {
    const items = [
      { id: '1', name: 'Mochila Andes', sku: 'MCH-01', stock: 2, low_stock_threshold: 3, is_active: true },
      { id: '2', name: 'Cartera Sur', sku: 'CRT-02', stock: 8, low_stock_threshold: 3, is_active: false }
    ];
    assert.equal(core.filterProducts(items, 'andes', 'all').length, 1);
    assert.equal(core.filterProducts(items, '', 'low').length, 1);
    assert.deepEqual(core.computeCatalogStats(items), { total: 2, active: 1, stock: 10, low: 1 });
  });
});


 test('stock movement preview validates integer quantities and prevents negative stock',()=>{
  assert.deepEqual(core.calculateStockMovement(5,'unavailable','5'),{valid:true,current:5,quantity:5,delta:-5,result:0});
  assert.equal(core.calculateStockMovement(0,'entry','5').result,5);
  for(const raw of ['', '0','-1','1.5','10001','1e3'])assert.equal(core.calculateStockMovement(5,'entry',raw).valid,false);
  assert.equal(core.calculateStockMovement(5,'unavailable','6').valid,false);
  assert.equal(core.calculateStockMovement(5,'unknown','1').valid,false);
 });
