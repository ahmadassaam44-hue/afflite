<?php
// تحليل الطلب (السحب) على منصات الدروبشيبنج — بيتشال بعد الاستخدام
define('WF_NO_CLOSURE', true);
require __DIR__ . '/config.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
if (($_GET['t'] ?? '') !== 'tp2d') { http_response_code(404); echo '{"ok":false}'; exit; }
if (!empty($_GET['cleanup'])) { echo json_encode(['ok' => @unlink(__FILE__)]); exit; }
set_time_limit(90);
@ini_set('memory_limit', '400M');

$PLATS = ['vendoor', 'safqa', 'timehand', 'angazny', 'mnfean', 'm5zoon'];
$orders = (array)jload('orders.json', []);
$out = ['ok' => true, 'orders_total' => count($orders)];

// شكل الطلب
if ($orders) $out['order_keys'] = array_values(array_slice(array_keys((array)$orders[count($orders) - 1]), 0, 30));

// كتالوج دلوقتي
$cat = [];
$cat_count = [];
foreach ($PLATS as $p) {
    $rows = (array)jload('lite_' . $p . '.json', []);
    $cat_count[$p] = count($rows);
    foreach ($rows as $r) {
        if (!is_array($r)) continue;
        $cat[$p . '#' . (string)($r['id'] ?? '')] = [
            'name'  => (string)($r['name'] ?? ''),
            'price' => (float)($r['price'] ?? 0),
            'stock' => $r['stock'] ?? null,
        ];
    }
}
$out['catalog_now'] = $cat_count;

// تجميع الطلبات لكل منتج
$agg = [];
$plat_tot = [];
foreach ($orders as $o) {
    if (!is_array($o)) continue;
    $p = strtolower((string)($o['plat'] ?? ''));
    if (!in_array($p, $PLATS, true)) continue;
    $id = (string)($o['id'] ?? '');
    if ($id === '') continue;
    $qty = max(1, (int)($o['qty'] ?? 1));
    $total = (float)($o['total'] ?? 0);
    $st = status_key((string)($o['status'] ?? ''));
    $k = $p . '#' . $id;
    if (!isset($agg[$k])) $agg[$k] = ['o' => 0, 'q' => 0, 'rev' => 0.0, 'd' => 0, 'c' => 0, 'first' => '', 'last' => ''];
    $agg[$k]['o']++;
    $agg[$k]['q'] += $qty;
    $agg[$k]['rev'] += $total;
    if ($st === 'delivered') $agg[$k]['d']++;
    if (in_array($st, ['cancelled', 'returned', 'rejected'], true)) $agg[$k]['c']++;
    $at = substr((string)($o['at'] ?? ''), 0, 10);
    if ($at !== '') {
        if ($agg[$k]['first'] === '' || $at < $agg[$k]['first']) $agg[$k]['first'] = $at;
        if ($at > $agg[$k]['last']) $agg[$k]['last'] = $at;
    }
    if (!isset($plat_tot[$p])) $plat_tot[$p] = ['o' => 0, 'rev' => 0.0, 'items' => []];
    $plat_tot[$p]['o']++;
    $plat_tot[$p]['rev'] += $total;
    $plat_tot[$p]['items'][$id] = 1;
}
$out['platforms'] = [];
foreach ($PLATS as $p) {
    $t = $plat_tot[$p] ?? ['o' => 0, 'rev' => 0.0, 'items' => []];
    $out['platforms'][$p] = [
        'orders' => (int)$t['o'],
        'revenue' => (int)round($t['rev']),
        'products_with_orders' => count($t['items']),
        'products_now' => $cat_count[$p],
    ];
}

// ترتيب: عدد الطلبات ثم الكمية
uasort($agg, function ($a, $b) {
    if ($a['o'] === $b['o']) return $b['q'] <=> $a['q'];
    return $b['o'] <=> $a['o'];
});
$out['products_with_orders'] = count($agg);

$today = strtotime('now');
$rows = [];
$rank = 0;
foreach ($agg as $k => $a) {
    $rank++;
    if ($rank > 100) break;
    [$p, $id] = explode('#', $k, 2);
    $c = $cat[$k] ?? null;
    $weeks = 1;
    if ($a['first'] !== '') $weeks = max(1, round(($today - strtotime($a['first'])) / 604800, 1));
    $rows[] = [
        'r' => $rank, 'p' => $p, 'id' => $id,
        'n' => mb_substr($c['name'] ?? '(مش في الكتالوج حاليًا)', 0, 26),
        'o' => $a['o'], 'q' => $a['q'], 'rev' => (int)round($a['rev']),
        'd' => $a['d'], 'c' => $a['c'],
        'first' => $a['first'], 'last' => $a['last'],
        'w' => $weeks, 'rate' => round($a['o'] / $weeks, 2),
        'price' => (int)round($c['price'] ?? 0),
        'instock' => $c === null ? -1 : (int)(($c['stock'] ?? 1) ? 1 : 0),
    ];
}
$out['top'] = $rows;
echo json_encode($out, JSON_UNESCAPED_UNICODE);
