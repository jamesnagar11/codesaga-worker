from Solution import Solution
class TwoSum:
    class TestCase:
        def __init__(self, nums, target, expected):
            self.nums = nums
            self.target = target
            self.expected = expected

    @staticmethod
    def get_test_cases():
        return [
            # Basic Test Cases
            TwoSum.TestCase([2, 7, 11, 15], 9, [0, 1]),
            TwoSum.TestCase([1, 2, 3, 4, 5], 6, [1, 3]),  # Or [0, 4]
            TwoSum.TestCase([-3, 4, 3, 90], 0, [0, 2]),

            # Edge Cases
            TwoSum.TestCase([3, 3], 6, [0, 1]),
            TwoSum.TestCase([1], 2, []),
            TwoSum.TestCase([], 5, []),

            # Large Input Cases
            TwoSum.TestCase(TwoSum.generate_large_array(10_000), 19999, [9999, 10000]),
            TwoSum.TestCase([1_000_000, -1_000_000, 3, 7], 0, [0, 1]),

            # Special Cases
            TwoSum.TestCase([1, 2, 3, 4], 10, []),
            TwoSum.TestCase([5, 5, 5], 10, [0, 1]),
            TwoSum.TestCase([0, 4, 3, 0], 0, [0, 3])
        ]

    @staticmethod
    def generate_large_array(size):
        return [i for i in range(size + 1)]

    @staticmethod
    def main():
        test_cases = TwoSum.get_test_cases()
        solution = Solution()
        success = True
        for test_case in test_cases:
            output = solution.twoSum(test_case.nums, test_case.target)
            if len(output) != len(test_case.expected):
                success = False
                break
            for i in range(len(output)):
                if output[i] != test_case.expected[i]:
                    success = False
                    break
        if success:
            print("Test Case Passed Two Sum")
        else:
            print("Wrong Answer")

if __name__ == "__main__":
    TwoSum.main()
