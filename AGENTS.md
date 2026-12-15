<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Retired fleet modules (drivers, expenses, maintenance records and document deadlines) must not be queried or rendered; vehicle maintenance remains a status and reminders remain manual. This preserves the reduced product scope.
- Vehicle reports retain PDF/Excel vehicle listings and status summaries without expense, mileage or maintenance-history sections. This keeps exports aligned with the remaining fleet data.
- Vehicle status views share one listing/editor component and the same vehicle query cache; view filtering is centralized in a tested helper so status changes and counters stay consistent without duplicating records.
- Label filtering uses the shared listing helper for both vehicle tabs; inclusion is a union and exclusion its complement, so counters and views stay consistent.
