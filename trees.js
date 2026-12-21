// ================================================================
// trees.js — All 3 Unit II Data Structures in ~150 readable lines
// Operating hours: 8:00 (hour 8) to 20:00 (hour 20) -> 12 hourly slots
// Slot index 0 = 8:00–9:00, slot 1 = 9:00–10:00, ..., slot 11 = 19:00–20:00
// ================================================================

const START_HOUR = 8;
const END_HOUR = 20;
const SLOTS = END_HOUR - START_HOUR; // 12 slots

// ----------------------------------------------------------------
// 1. INTERVAL TREE (for clash-free room booking)
//    Each node stores one booking [start, end) and maxEnd in subtree.
// ----------------------------------------------------------------
class IntervalNode {
  constructor(booking) {
    this.booking = booking;
    this.maxEnd = booking.end;
    this.left = null;
    this.right = null;
  }
}

class IntervalTree {
  constructor() {
    this.root = null;
  }

  // Half-open overlap check: 9-10 and 10-11 do NOT clash.
  static overlaps(start1, end1, start2, end2) {
    return start1 < end2 && start2 < end1;
  }

  // Find a clashing booking in O(log n) average time
  findClash(start, end, node = this.root) {
    if (!node) return null;

    if (IntervalTree.overlaps(node.booking.start, node.booking.end, start, end)) {
      return node.booking;
    }

    // Check left subtree if it may contain an interval ending after `start`
    if (node.left && node.left.maxEnd > start) {
      const leftHit = this.findClash(start, end, node.left);
      if (leftHit) return leftHit;
    }

    // Check right subtree if current node starts before `end`
    if (node.right && node.booking.start < end) {
      return this.findClash(start, end, node.right);
    }

    return null;
  }

  // Insert booking ordered by start time, updating maxEnd on the way up
  insert(booking) {
    const clash = this.findClash(booking.start, booking.end);
    if (clash) return { ok: false, clash };

    const insertNode = (node) => {
      if (!node) return new IntervalNode(booking);
      if (booking.start < node.booking.start) {
        node.left = insertNode(node.left);
      } else {
        node.right = insertNode(node.right);
      }
      node.maxEnd = Math.max(node.maxEnd, booking.end);
      return node;
    };

    this.root = insertNode(this.root);
    return { ok: true, clash: null };
  }

  // Simple rebuild-free list of all bookings (in-order = sorted by start time)
  getAll(node = this.root, out = []) {
    if (!node) return out;
    this.getAll(node.left, out);
    out.push(node.booking);
    this.getAll(node.right, out);
    return out;
  }

  // Remove a booking by id and rebuild the room tree cleanly
  removeById(id) {
    const remaining = this.getAll().filter((b) => b.id !== id);
    this.root = null;
    for (const b of remaining) this.insert(b);
  }
}

// ----------------------------------------------------------------
// 2. SEGMENT TREE (for total people in the block at any moment)
//    Stores max people in each range + lazy value for fast range-add.
// ----------------------------------------------------------------
class SegmentTree {
  constructor(size = SLOTS) {
    this.n = size;
    this.max = new Array(4 * size).fill(0);
    this.lazy = new Array(4 * size).fill(0);
  }

  // Push pending lazy update down to left and right children
  push(node, l, r) {
    if (this.lazy[node] !== 0 && l !== r) {
      const val = this.lazy[node];
      this.max[2 * node] += val;
      this.lazy[2 * node] += val;
      this.max[2 * node + 1] += val;
      this.lazy[2 * node + 1] += val;
      this.lazy[node] = 0;
    }
  }

  // Add `people` to every hour in [startHour, endHour) -> O(log n)
  addRange(startHour, endHour, people) {
    const ql = startHour - START_HOUR;
    const qr = endHour - START_HOUR - 1;

    const update = (node, l, r) => {
      if (ql <= l && r <= qr) {
        this.max[node] += people;
        this.lazy[node] += people;
        return;
      }
      this.push(node, l, r);
      const mid = Math.floor((l + r) / 2);
      if (ql <= mid) update(2 * node, l, mid);
      if (qr > mid) update(2 * node + 1, mid + 1, r);
      this.max[node] = Math.max(this.max[2 * node], this.max[2 * node + 1]);
    };

    if (ql <= qr) update(1, 0, this.n - 1);
  }

  // Get exact people in the block at a given hour -> O(log n)
  getPeopleAt(hour) {
    const idx = hour - START_HOUR;

    const query = (node, l, r) => {
      if (l === r) return this.max[node];
      this.push(node, l, r);
      const mid = Math.floor((l + r) / 2);
      if (idx <= mid) return query(2 * node, l, mid);
      return query(2 * node + 1, mid + 1, r);
    };

    if (idx < 0 || idx >= this.n) return 0;
    return query(1, 0, this.n - 1);
  }

  // Peak occupancy anywhere in the day -> O(1) from root!
  getPeakPeople() {
    return this.max[1];
  }
}

// ----------------------------------------------------------------
// 3. UNION TREE (for total hours Power & AC must run)
//    Merges overlapping bookings so shared AC is NOT counted twice.
// ----------------------------------------------------------------
class UnionTree {
  constructor(size = SLOTS) {
    this.n = size;
    this.count = new Array(4 * size).fill(0);   // how many bookings cover this whole node
    this.covered = new Array(4 * size).fill(0); // total active hours inside this node
  }

  // Recompute covered hours from cover count and children (the key Union Tree rule!)
  updateNode(node, l, r) {
    if (this.count[node] > 0) {
      this.covered[node] = r - l + 1; // whole span is ON
    } else if (l === r) {
      this.covered[node] = 0;         // leaf is OFF
    } else {
      this.covered[node] = this.covered[2 * node] + this.covered[2 * node + 1];
    }
  }

  // delta = +1 to add a booking, -1 to remove a booking -> O(log n)
  updateRange(startHour, endHour, delta) {
    const ql = startHour - START_HOUR;
    const qr = endHour - START_HOUR - 1;

    const update = (node, l, r) => {
      if (ql <= l && r <= qr) {
        this.count[node] += delta;
        this.updateNode(node, l, r);
        return;
      }
      const mid = Math.floor((l + r) / 2);
      if (ql <= mid) update(2 * node, l, mid);
      if (qr > mid) update(2 * node + 1, mid + 1, r);
      this.updateNode(node, l, r);
    };

    if (ql <= qr) update(1, 0, this.n - 1);
  }

  // Total hours Power & AC must run -> O(1) directly from root!
  getTotalHours() {
    return this.covered[1];
  }

  // Check if a single hour is ON (for drawing the Power/AC strip)
  isHourOn(hour) {
    const idx = hour - START_HOUR;
    const check = (node, l, r) => {
      if (this.count[node] > 0) return true;
      if (l === r) return false;
      const mid = Math.floor((l + r) / 2);
      if (idx <= mid) return check(2 * node, l, mid);
      return check(2 * node + 1, mid + 1, r);
    };
    return check(1, 0, this.n - 1);
  }
}
