import sys
import types
import importlib
import unittest
from unittest.mock import patch

sys.path.append("../src/lib")

# Keep the utility tests independent of installed services and system configuration.
with patch.dict(sys.modules, {
    name: types.ModuleType(name)
    for name in ("ConfigManager", "ServiceUtils", "docker", "psutil")
}):
    other_utils_module = importlib.import_module("OtherUtils")


class TestOtherUtils(unittest.TestCase):
    def test_human_size_large_value(self):
        """Ensure extremely large sizes do not raise an error"""
        try:
            result = other_utils_module.OtherUtils.human_size(2 ** 100)
        except Exception as exc:
            self.fail(f"human_size raised an exception: {exc}")
        self.assertIsInstance(result, str)
        self.assertTrue(len(result) > 0)


if __name__ == "__main__":
    unittest.main()
