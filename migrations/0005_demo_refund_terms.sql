-- Supersedes the two original fictional refundable scenarios; never applies to research leads.
UPDATE room_options SET deposit_refund_terms='Demo partial refund: 50% within 30 days after move-out, less documented damage costs.' WHERE id='room-d06' AND rent_basis='demo';
UPDATE room_options SET deposit_refund_terms='Demo non-refundable deposit: no deposit refund on move-out.' WHERE id='room-d08' AND rent_basis='demo';
