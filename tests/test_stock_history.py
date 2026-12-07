import json
import os
import tempfile
import unittest
from unittest.mock import patch

from updater import stock_history, update_catalog


class StockHistoryTests(unittest.TestCase):
    def test_item_qty_prefers_real_variant_rows(self):
        item = {'id': 'a', 'stock': 999999,
                'extra': {'stock_rows': [{'qty': 5}, {'qty': 7}]}}
        self.assertEqual(stock_history.item_qty(item), 12)

    def test_item_qty_ignores_unlimited(self):
        item = {'id': 'b', 'stock': 999999,
                'extra': {'stock_rows': [{'qty': 999999}]}}
        self.assertIsNone(stock_history.item_qty(item))

    def test_item_qty_falls_back_to_description_table(self):
        item = {'id': 'c', 'stock': 999999, 'extra': {},
                'desc': 'اسود 4 3% 100 اسود 6 3% 0 اسود 8 3% 5'}
        self.assertEqual(stock_history.item_qty(item), 105)

    def test_item_qty_skips_bare_zero_without_table(self):
        self.assertIsNone(stock_history.item_qty({'id': 'z', 'stock': 0, 'extra': {}}))
        self.assertEqual(stock_history.item_qty(
            {'id': 'z2', 'stock': 0, 'extra': {'stock_rows': [{'qty': 0}, {'qty': 0}]}}), 0)

    def test_item_qty_reads_stock_table(self):
        item = {'id': 'd', 'stock': 999999,
                'extra': {'stock_table': {'sizes': ['S', 'M'], 'quantities': [12, 5]}}}
        self.assertEqual(stock_history.item_qty(item), 17)

    def test_item_qty_ignores_open_stock_table(self):
        item = {'id': 'e', 'stock': 999999,
                'extra': {'stock_table': {'quantities': [999999]}}}
        self.assertIsNone(stock_history.item_qty(item))

    def test_record_skips_unchanged_values(self):
        with tempfile.TemporaryDirectory() as data_dir:
            stock_history.record('vendoor', [{'id': 'y', 'stock': 30}], data_dir, day='2026-12-01')
            stock_history.record('vendoor', [{'id': 'y', 'stock': 30}], data_dir, day='2026-12-02')
            hist = stock_history.load(data_dir)
        self.assertEqual(hist['vendoor#y'], [['2026-12-01', 30]])

    def test_record_keeps_one_point_per_day_and_keeps_baseline(self):
        with tempfile.TemporaryDirectory() as data_dir:
            stock_history.record('safqa', [{'id': 'x', 'stock': 100}], data_dir, day='2026-12-01')
            stock_history.record('safqa', [{'id': 'x', 'stock': 80}], data_dir, day='2026-12-02')
            stock_history.record('safqa', [{'id': 'x', 'stock': 75}], data_dir, day='2026-12-02')
            hist = stock_history.load(data_dir)
        self.assertEqual(hist['safqa#x'], [['2026-12-01', 100], ['2026-12-02', 75]])

    def test_open_production_records_before_blanking_stock(self):
        with tempfile.TemporaryDirectory() as data_dir:
            rows = [{'id': 'p1', 'stock': 40, 'extra': {'stock_rows': [{'qty': 40}]}}]
            for name in ('vendoor.json', 'lite_vendoor.json'):
                with open(os.path.join(data_dir, name), 'w', encoding='utf-8') as stream:
                    json.dump(rows, stream)
            with patch.object(update_catalog, 'DATA', data_dir):
                update_catalog.force_open_production()
            hist = stock_history.load(data_dir)
            with open(os.path.join(data_dir, 'vendoor.json'), encoding='utf-8') as stream:
                saved = json.load(stream)
        self.assertEqual(saved[0]['stock'], 999999)
        self.assertEqual(hist['vendoor#p1'][0][1], 40)


if __name__ == '__main__':
    unittest.main()
