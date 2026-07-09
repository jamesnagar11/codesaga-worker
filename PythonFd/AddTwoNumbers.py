from ListNode import ListNode
from Solution import Solution

class TestCase:
    def __init__(self, l1, l2, expected):
        self.l1 = l1
        self.l2 = l2
        self.expected = expected

class AddTwoNumbers:
    def get_test_cases(self):
        return [
            # Example Test Cases
            TestCase(
                self.create_linked_list([2, 4, 3]),
                self.create_linked_list([5, 6, 4]),
                self.create_linked_list([7, 0, 8])
            ),
            TestCase(
                self.create_linked_list([0]),
                self.create_linked_list([0]),
                self.create_linked_list([0])
            ),
            TestCase(
                self.create_linked_list([9, 9, 9, 9, 9, 9, 9]),
                self.create_linked_list([9, 9, 9, 9]),
                self.create_linked_list([8, 9, 9, 9, 0, 0, 0, 1])
            ),

            # Edge Cases
            TestCase(
                self.create_linked_list([1]),
                self.create_linked_list([9]),
                self.create_linked_list([0, 1])
            ),
            TestCase(
                self.create_linked_list([5, 6]),
                self.create_linked_list([5, 4]),
                self.create_linked_list([0, 1, 1])
            ),

            # Larger Lists
            TestCase(
                self.create_linked_list([1, 2, 3, 4, 5]),
                self.create_linked_list([5, 6, 7, 8, 9]),
                self.create_linked_list([6, 8, 0, 3, 5, 1])
            )
        ]

    def create_linked_list(self, values):
        dummy = ListNode(0)
        current = dummy
        for val in values:
            current.next = ListNode(val)
            current = current.next
        return dummy.next

def main():
    main_obj = AddTwoNumbers()
    test_cases = main_obj.get_test_cases()
    obj = Solution()
    success = True

    for i, test_case in enumerate(test_cases):
        l1 = test_case.l1
        l2 = test_case.l2
        expected = test_case.expected
        output_list = obj.addTwoNumbers(l1, l2)
        temp = expected

        while temp is not None:
            if output_list is None or output_list.val != temp.val:
                success = False
                break
            output_list = output_list.next
            temp = temp.next

        if not success:
            break

    if success:
        print("Accepted python Two Sum")
    else:
        print("Wrong Answer")

if __name__ == "__main__":
    main()
