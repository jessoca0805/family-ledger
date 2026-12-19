import { computed, Injectable } from '@angular/core';
import { syncedList } from '../sync/synced-state';
import { Issue, IssueStatus, Todo } from '../models/issue';
import { uid } from '../utils/date';

export type IssueDraft = Omit<Issue, 'id' | 'createdAt' | 'status' | 'fixedAt'>;

/** 測試回報：問題與待辦（兩支手機同步）。載入範例資料、清除帳本時不會被清掉 */
@Injectable({ providedIn: 'root' })
export class IssuesStore {
  private readonly issueState = syncedList<Issue>('issues', { keepOnReset: true });
  private readonly todoState = syncedList<Todo>('todos', { keepOnReset: true });

  /** 新的在前 */
  readonly issues = computed(() => [...this.issueState()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  readonly todos = computed(() => [...this.todoState()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));

  /** 導覽列上的數字：還沒處理的問題 */
  readonly openCount = computed(() => this.issueState().filter((i) => i.status === 'open').length);

  issue(id: string): Issue | undefined {
    return this.issueState().find((i) => i.id === id);
  }

  todosOf(issueId: string): Todo[] {
    return this.todos().filter((t) => t.issueId === issueId);
  }

  addIssue(draft: IssueDraft, withTodo: boolean): { issue: Issue; todo?: Todo } {
    const now = new Date().toISOString();
    const issue: Issue = { ...draft, title: draft.title.trim(), detail: draft.detail.trim(), id: uid(), status: 'open', createdAt: now };
    this.issueState.update((list) => [...list, issue]);
    const todo = withTodo ? this.addTodo(`修好：${issue.title}`, issue.id) : undefined;
    return { issue, todo };
  }

  updateIssue(id: string, patch: Partial<IssueDraft>): void {
    this.issueState.update((list) =>
      list.map((i) => (i.id === id ? { ...i, ...patch, title: (patch.title ?? i.title).trim() || i.title } : i)),
    );
  }

  setStatus(id: string, status: IssueStatus): void {
    this.issueState.update((list) =>
      list.map((i) =>
        i.id === id ? { ...i, status, fixedAt: status === 'fixed' ? new Date().toISOString() : undefined } : i,
      ),
    );
  }

  /** withTodos = 連它拆出來的待辦一起刪；否則待辦留著、變成自己的待辦 */
  removeIssue(id: string, withTodos: boolean): void {
    this.issueState.update((list) => list.filter((i) => i.id !== id));
    this.todoState.update((list) =>
      withTodos
        ? list.filter((t) => t.issueId !== id)
        : list.map((t) => (t.issueId === id ? { ...t, issueId: undefined } : t)),
    );
  }

  addTodo(text: string, issueId?: string): Todo {
    const todo: Todo = { id: uid(), text: text.trim(), done: false, createdAt: new Date().toISOString() };
    if (issueId) todo.issueId = issueId;
    this.todoState.update((list) => [...list, todo]);
    return todo;
  }

  toggleTodo(id: string, done: boolean): void {
    this.todoState.update((list) =>
      list.map((t) => (t.id === id ? { ...t, done, doneAt: done ? new Date().toISOString() : undefined } : t)),
    );
  }

  removeTodo(id: string): void {
    this.todoState.update((list) => list.filter((t) => t.id !== id));
  }
}
