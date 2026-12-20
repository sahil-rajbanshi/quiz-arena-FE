import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  onChange: (page: number) => void;
  busy?: boolean;
}

export function Pagination({ page, limit, total, hasMore, onChange, busy }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, limit)));
  if (total <= limit && page === 1) return null;

  return (
    <nav className="pagination" aria-label="Pagination">
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1 || busy}
      >
        <ChevronLeft size={16} aria-hidden="true" />
        Previous
      </button>
      <span className="pagination__label">
        Page <strong>{page}</strong> of {totalPages}
      </span>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={() => onChange(page + 1)}
        disabled={!hasMore || busy}
      >
        Next
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  );
}
