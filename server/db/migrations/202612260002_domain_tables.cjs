// Frozen translation of the reviewed ERD. Do not edit schema-v1.json after release;
// future schema changes require a new numbered migration.
const model = require('../schema-v1.json');
const identity = new Set(['users', 'roles', 'user_roles', 'businesses', 'business_members']);
const domain = model.filter(table => !identity.has(table.name));
const primaryKeys = {
  design_item_assets: ['design_item_id', 'asset_id', 'usage'],
  complaint_assets: ['complaint_id', 'asset_id'],
  campaign_products: ['campaign_id', 'product_id'],
};
const longText = new Set(['description', 'notes', 'note', 'content', 'requested_change', 'decision_note', 'hold_reason', 'failure_note', 'occasion_notes', 'reason']);
exports.config = { transaction: false };
exports.up = async db => {
  for (const table of domain) {
    await db.schema.createTable(table.name, t => {
      t.engine('InnoDB'); t.charset('utf8mb4'); t.collate('utf8mb4_unicode_ci');
      for (const field of table.columns) {
        const { name, type, nullable } = field;
        let c;
        if (type === 'UUID') c = t.uuid(name);
        else if (type === 'TEXT') c = longText.has(name) ? t.text(name, 'mediumtext') : t.string(name, name.includes('status') || name === 'state' || name === 'environment' ? 40 : 255);
        else if (type === 'JSONB') c = t.json(name);
        else if (type === 'TIMESTAMPTZ') c = t.dateTime(name, { precision: 3 });
        else if (type === 'DATE') c = t.date(name);
        else if (type === 'INTEGER') c = t.integer(name);
        else if (type === 'BIGINT') c = t.bigInteger(name);
        else if (type === 'BOOLEAN') c = t.boolean(name);
        else if (type === 'CHAR(3)') c = t.specificType(name, 'CHAR(3)');
        else if (type.startsWith('NUMERIC')) {
          const [precision, scale] = type.match(/\d+/g).map(Number); c = t.decimal(name, precision, scale);
        } else throw new Error(`Unsupported schema type: ${type}`);
        nullable ? c.nullable() : c.notNullable();
        if (name === 'id') c.primary();
        if (['created_at', 'updated_at'].includes(name)) c.defaultTo(db.fn.now(3));
        if (name === 'currency') c.defaultTo('PKR');
        if (['active', 'required'].includes(name)) c.defaultTo(name === 'active');
        if (['consumed_quantity', 'released_quantity', 'attempt_count', 'sort_order', 'discount_amount', 'tax_amount'].includes(name)) c.defaultTo(0);
        if (name === 'row_version') c.defaultTo(1);
      }
      if (primaryKeys[table.name]) t.primary(primaryKeys[table.name]);
    });
  }
};
exports.down = async db => {
  for (const table of [...domain].reverse()) await db.schema.dropTable(table.name);
};
