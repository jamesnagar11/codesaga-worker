import java.util.*;
    class Solution {
    public ListNode addTwoNumbers(ListNode l1, ListNode l2) {
        ListNode head = new ListNode();
        ListNode tail = head;
        int carry = 0;
        while(l1 != null && l2 != null) {
            int add = l1.val + l2.val;
            int sum = add + carry;
            ListNode temp = new ListNode(sum%10);
            tail.next = temp;
            tail = tail.next;
            carry = sum / 10;
            l1 = l1.next;
            l2 = l2.next;
        }
        while(l1 != null) {
            int sum = l1.val + carry;
            ListNode temp = new ListNode(sum%10);
            tail.next = temp;
            tail = tail.next;
            carry = sum / 10;
            l1 = l1.next;
        }
        while(l2 != null) {
            int sum = l2.val + carry;
            ListNode temp = new ListNode(sum%10);
            tail.next = temp;
            tail = tail.next;
            carry = sum / 10;
            l2 = l2.next;
        }
        if(carry == 1) {
            ListNode temp = new ListNode(carry);
            tail.next = temp;
            tail = tail.next;
        }
        return head.next;
    }
}