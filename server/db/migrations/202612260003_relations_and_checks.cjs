const { createHash } = require('node:crypto');
const model = require('../schema-v1.json');
const identity = new Set(['users', 'roles', 'user_roles', 'businesses', 'business_members']);
const domain = model.filter(table => !identity.has(table.name));
const name = (...parts) => 'gl_' + createHash('sha256').update(parts.join(':')).digest('hex').slice(0, 20);
const unique = {
  recipients: [['id', 'owner_user_id']],
  products: [['id', 'business_id']],
  product_variants: [['sku'], ['id', 'product_id']],
  product_options: [['product_id', 'code']],
  inventory_reservations: [['order_item_id'], ['contribution_id']],
  assets: [['object_key']],
  gift_designs: [['id', 'owner_user_id']],
  design_versions: [['design_id', 'version_no'], ['id', 'design_id']],
  design_items: [['id', 'design_version_id']],
  chat_messages: [['session_id', 'sequence_no']],
  orders: [['order_number'], ['id', 'environment'], ['id', 'buyer_user_id'], ['id', 'design_id'], ['design_id']],
  order_items: [['id', 'variant_id'], ['id', 'order_id'], ['order_id', 'source_design_item_id']],
  fulfillment_tasks: [['order_item_id']],
  shipments: [['order_id', 'attempt_no'], ['id', 'order_id'], ['courier_name', 'tracking_reference']],
  campaigns: [['code']],
  campaign_redemptions: [['id', 'campaign_id']],
  contributions: [['id', 'variant_id'], ['id', 'campaign_id']],
  contribution_entries: [['reference']],
  campaign_funding_allocations: [['contribution_id', 'redemption_id']],
  campaign_expenses: [['reference']],
  payments: [['id', 'provider', 'environment'], ['idempotency_key'], ['provider', 'environment', 'provider_reference']],
  payment_events: [['provider', 'environment', 'external_event_id']],
  refunds: [['idempotency_key'], ['provider', 'environment', 'provider_refund_reference']],
  outbox_messages: [['deduplication_key']],
};
const composite = [
  ['gift_designs', ['recipient_id', 'owner_user_id'], 'recipients', ['id', 'owner_user_id']],
  ['chat_sessions', ['design_id', 'user_id'], 'gift_designs', ['id', 'owner_user_id']],
  ['orders', ['design_id', 'buyer_user_id'], 'gift_designs', ['id', 'owner_user_id']],
  ['orders', ['recipient_id', 'buyer_user_id'], 'recipients', ['id', 'owner_user_id']],
  ['orders', ['approved_version_id', 'design_id'], 'design_versions', ['id', 'design_id']],
  ['order_items', ['source_design_item_id', 'design_version_id'], 'design_items', ['id', 'design_version_id']],
  ['order_items', ['superseded_by_item_id', 'order_id'], 'order_items', ['id', 'order_id']],
  ['order_approvals', ['order_id', 'design_id'], 'orders', ['id', 'design_id']],
  ['order_approvals', ['design_version_id', 'design_id'], 'design_versions', ['id', 'design_id']],
  ['order_approvals', ['order_id', 'approved_by_user_id'], 'orders', ['id', 'buyer_user_id']],
  ['change_requests', ['affected_order_item_id', 'order_id'], 'order_items', ['id', 'order_id']],
  ['order_events', ['order_item_id', 'order_id'], 'order_items', ['id', 'order_id']],
  ['order_events', ['shipment_id', 'order_id'], 'shipments', ['id', 'order_id']],
  ['complaints', ['order_item_id', 'order_id'], 'order_items', ['id', 'order_id']],
  ['inventory_reservations', ['order_item_id', 'variant_id'], 'order_items', ['id', 'variant_id']],
  ['inventory_reservations', ['contribution_id', 'variant_id'], 'contributions', ['id', 'variant_id']],
  ['campaign_redemptions', ['order_id', 'user_id'], 'orders', ['id', 'buyer_user_id']],
  ['campaign_funding_allocations', ['contribution_id', 'campaign_id'], 'contributions', ['id', 'campaign_id']],
  ['campaign_funding_allocations', ['redemption_id', 'campaign_id'], 'campaign_redemptions', ['id', 'campaign_id']],
  ['campaign_expenses', ['contribution_id', 'campaign_id'], 'contributions', ['id', 'campaign_id']],
  ['payments', ['order_id', 'environment'], 'orders', ['id', 'environment']],
  ['payments', ['order_id', 'payer_user_id'], 'orders', ['id', 'buyer_user_id']],
  ['payment_events', ['payment_id', 'provider', 'environment'], 'payments', ['id', 'provider', 'environment']],
  ['refunds', ['payment_id', 'provider', 'environment'], 'payments', ['id', 'provider', 'environment']],
];
const checks = {
  inventory_reservations: [
    '(order_item_id IS NULL) <> (contribution_id IS NULL)',
    'quantity > 0 AND consumed_quantity >= 0 AND released_quantity >= 0 AND consumed_quantity + released_quantity <= quantity',
  ],
  orders: ['gift_amount >= 0 AND discount_amount >= 0 AND discount_amount <= gift_amount AND tax_amount >= 0',
    'delivery_amount IS NULL OR delivery_amount >= 0', '(packing_checked_at IS NULL) = (packing_checked_by IS NULL)',
    'agreed_delivery_end IS NULL OR agreed_delivery_start IS NULL OR agreed_delivery_end >= agreed_delivery_start'],
  order_events: ['order_item_id IS NULL OR shipment_id IS NULL'],
  order_items: ['quantity > 0 AND unit_price >= 0 AND unit_cost >= 0', 'superseded_by_item_id IS NULL OR superseded_by_item_id <> id'],
  product_variants: ['unit_price >= 0 AND unit_cost >= 0',
    "(stock_mode = 'finite' AND stock_on_hand IS NOT NULL AND stock_on_hand >= 0) OR (stock_mode = 'made_to_order' AND stock_on_hand IS NULL)"],
  campaigns: ['ends_at > starts_at',
    "(campaign_type = 'awareness' AND discount_type = 'none' AND discount_value = 0) OR (campaign_type = 'discount' AND code IS NOT NULL AND ((discount_type = 'percentage' AND discount_value > 0 AND discount_value <= 100) OR (discount_type = 'fixed' AND discount_value > 0)))",
    'minimum_gift_amount >= 0 AND per_user_limit > 0'],
  campaign_redemptions: ['discount_amount > 0 AND discount_amount <= eligible_subtotal'],
  contributions: ["(kind = 'budget' AND committed_amount IS NOT NULL AND committed_amount > 0 AND variant_id IS NULL AND committed_quantity IS NULL AND unit_cost_snapshot IS NULL) OR (kind = 'product' AND variant_id IS NOT NULL AND committed_quantity IS NOT NULL AND committed_quantity > 0 AND unit_cost_snapshot IS NOT NULL AND unit_cost_snapshot >= 0 AND committed_amount IS NULL)"],
  contribution_entries: ['(amount IS NOT NULL AND amount > 0 AND quantity IS NULL) OR (quantity IS NOT NULL AND quantity > 0 AND amount IS NULL)'],
  campaign_funding_allocations: ['amount > 0'], campaign_expenses: ['amount > 0'],
  payments: ['amount > 0', 'provider_fee_amount IS NULL OR provider_fee_amount >= 0'],
  refunds: ['amount > 0'],
  outbox_messages: ['(order_id IS NULL) <> (campaign_id IS NULL)', 'attempt_count >= 0'],
};
const indexes = {
  recipients: [['owner_user_id']], products: [['business_id', 'catalog_status']], product_variants: [['product_id', 'active']],
  gift_designs: [['owner_user_id', 'updated_at']], design_items: [['design_version_id']],
  orders: [['buyer_user_id', 'created_at'], ['status', 'planned_dispatch_at']], order_items: [['business_id', 'order_id']],
  fulfillment_tasks: [['status', 'assembly_due_at']], inventory_reservations: [['variant_id', 'state', 'expires_at']],
  campaign_redemptions: [['campaign_id', 'user_id', 'state']], contributions: [['campaign_id', 'business_id', 'state']],
  contribution_entries: [['contribution_id', 'occurred_at']], campaign_funding_allocations: [['contribution_id', 'state'], ['redemption_id', 'state']],
  campaign_expenses: [['contribution_id', 'state']], payments: [['order_id', 'environment', 'status']],
  refunds: [['payment_id', 'status']], order_events: [['order_id', 'created_at']], complaints: [['order_id', 'status']],
  outbox_messages: [['status', 'next_attempt_at']], audit_events: [['entity_type', 'entity_reference', 'created_at']],
};

exports.config = { transaction: false };
exports.up = async db => {
  for (const [table, keys] of Object.entries(unique)) {
    for (const columns of keys) await db.schema.alterTable(table, t => t.unique(columns, { indexName: name('uq', table, ...columns) }));
  }
  // Nullable UNIQUE generated keys replace PostgreSQL partial unique indexes.
  await db.raw("ALTER TABLE campaign_redemptions ADD active_order_id CHAR(36) GENERATED ALWAYS AS (CASE WHEN state IN ('held','redeemed') THEN order_id ELSE NULL END) STORED, ADD UNIQUE KEY campaign_active_order (active_order_id)");
  await db.raw("ALTER TABLE shipments ADD open_order_id CHAR(36) GENERATED ALWAYS AS (CASE WHEN status IN ('draft','quoted','booked','handed_over') THEN order_id ELSE NULL END) STORED, ADD UNIQUE KEY shipment_open_order (open_order_id)");
  for (const table of domain) {
    for (const field of table.columns.filter(c => c.ref)) {
      const [target, column] = field.ref.split('.');
      await db.schema.alterTable(table.name, t => t.foreign(field.name, name('fk', table.name, field.name)).references(column).inTable(target).onDelete('RESTRICT'));
    }
  }
  for (const [table, columns, target, targetColumns] of composite) {
    await db.schema.alterTable(table, t => t.foreign(columns, name('cfk', table, ...columns)).references(targetColumns).inTable(target).onDelete('RESTRICT'));
  }
  for (const [table, rules] of Object.entries(checks)) {
    for (const [i, rule] of rules.entries()) await db.raw('ALTER TABLE ?? ADD CONSTRAINT ?? CHECK (' + rule + ')', [table, name('check', table, String(i))]);
  }
  for (const table of domain) {
    if (table.columns.some(c => c.name === 'currency')) await db.raw("ALTER TABLE ?? ADD CONSTRAINT ?? CHECK (currency = 'PKR')", [table.name, name('currency', table.name)]);
  }
  for (const [table, keys] of Object.entries(indexes)) {
    for (const columns of keys) await db.schema.alterTable(table, t => t.index(columns, name('idx', table, ...columns)));
  }
};
exports.down = async db => {
  // Drop relationships before dropping any of the mutually referenced tables.
  for (const table of domain) {
    const rows = await db('information_schema.TABLE_CONSTRAINTS')
      .whereRaw('CONSTRAINT_SCHEMA = DATABASE()').where({ TABLE_NAME: table.name }).whereIn('CONSTRAINT_TYPE', ['FOREIGN KEY', 'CHECK'])
      .select('CONSTRAINT_NAME', 'CONSTRAINT_TYPE');
    for (const row of rows) {
      const kind = row.CONSTRAINT_TYPE === 'FOREIGN KEY' ? 'FOREIGN KEY' : 'CHECK';
      await db.raw(`ALTER TABLE ?? DROP ${kind} ??`, [table.name, row.CONSTRAINT_NAME]);
    }
  }
  for (const [table, keys] of Object.entries(unique)) for (const columns of keys) await db.schema.alterTable(table, t => t.dropUnique(columns, name('uq', table, ...columns)));
  for (const [table, keys] of Object.entries(indexes)) for (const columns of keys) await db.schema.alterTable(table, t => t.dropIndex(columns, name('idx', table, ...columns)));
  await db.schema.alterTable('campaign_redemptions', t => { t.dropUnique(['active_order_id'], 'campaign_active_order'); t.dropColumn('active_order_id'); });
  await db.schema.alterTable('shipments', t => { t.dropUnique(['open_order_id'], 'shipment_open_order'); t.dropColumn('open_order_id'); });
};
