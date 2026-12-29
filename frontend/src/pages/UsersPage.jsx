/**
 * Users: directory of every identity (EMS + Direct SaaS). Click a person to
 * open their profile and manage their access to every portal in one place.
 */
import { useEffect, useState } from 'react';
import { api } from '../api/identityApi.js';
import { CreateUserDialog } from '../components/CreateUserDialog.jsx';
import { PortalAccessControl } from '../components/PortalAccessControl.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Avatar, EmptyState, Modal, Pager, SkeletonRows, SourceBadge, StatusBadge } from '../components/ui/ui.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useUsers } from '../hooks/useUsers.js';

export function UsersPage({ portals, reloadPortals, notify }) {
  const departments = useAsync(() => api.listDepartments(), []);
  const designations = useAsync(() => api.listDesignations(), []);
  // EMS projects: the project filter and the (required) project picker for new users.
  const org = useAsync(() => api.org({ activeOnly: true }), []);
  const projects = org.data?.projects ?? [];
  const clients = org.data?.clients ?? [];
  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState({ search: '', source: '', status: '', departmentId: '', clientId: '', projectId: '', page: 1, pageSize: 25 });
  const set = (k, v) => setFilters((f) => ({ ...f, [k]: v, page: 1 }));

  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.search === searchInput.trim() ? f : { ...f, search: searchInput.trim(), page: 1 })), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { users, meta, loading, error, reload, updateAccess, isPending, replaceUser } = useUsers(filters, { notify });
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(null); // user object being deleted
  const [bulkOpen, setBulkOpen] = useState(false);
  const openUser = users.find((u) => u.id === openId);
  const removedCount = meta.removed_from_ems ?? 0;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Users</h1>
          <p className="muted">Everyone the Identity Center knows about. EMS users are kept in sync automatically.</p>
        </div>
        <div className="toolbar__right">
          {removedCount > 0 && (
            <button type="button" className="btn btn--danger" onClick={() => setBulkOpen(true)} title="Users the HRMS has deleted">
              <Icon name="trash" size={16} /> Delete {removedCount} removed from HRMS
            </button>
          )}
          <button type="button" className="btn btn--primary" onClick={() => setCreating(true)}>
            <Icon name="userPlus" size={16} /> Add Direct SaaS user
          </button>
        </div>
      </header>

      <section className="card card--flush">
        <div className="toolbar">
          <div className="chips" role="group" aria-label="Source">
            {[
              ['', 'All'],
              ['EMS', 'EMS'],
              ['DIRECT_SAAS', 'Direct SaaS'],
            ].map(([v, label]) => (
              <button key={label} type="button" className={`chip ${filters.source === v ? 'is-active' : ''}`} aria-pressed={filters.source === v} onClick={() => set('source', v)}>
                {label}
              </button>
            ))}
          </div>
          <div className="toolbar__right">
            <div className="search">
              <Icon name="search" size={16} />
              <input type="search" placeholder="Search name, email, staff ID" aria-label="Search users" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
            </div>
            <select
              className="select"
              aria-label="Client"
              value={filters.clientId}
              // A project of another client would show nobody: reset it with the client.
              onChange={(e) => setFilters((f) => ({ ...f, clientId: e.target.value, projectId: '', page: 1 }))}
            >
              <option value="">All clients</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select className="select" aria-label="Project" value={filters.projectId} onChange={(e) => set('projectId', e.target.value)}>
              <option value="">{filters.clientId ? 'All projects of this client' : 'All projects'}</option>
              {projects.filter((p) => !filters.clientId || p.client_id === filters.clientId).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                  {p.client_name ? ` · ${p.client_name}` : ''}
                </option>
              ))}
            </select>
            <select className="select" aria-label="Department" value={filters.departmentId} onChange={(e) => set('departmentId', e.target.value)}>
              <option value="">All departments</option>
              {departments.data?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.dept_name}
                </option>
              ))}
            </select>
            <select className="select" aria-label="Account status" value={filters.status} onChange={(e) => set('status', e.target.value)}>
              <option value="">Any status</option>
              <option value="ACTIVE">Active accounts</option>
              <option value="INACTIVE">Inactive accounts</option>
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table className="table table--clickable">
            <thead>
              <tr>
                <th>User</th>
                <th>Department / Designation</th>
                <th>Projects</th>
                <th>Portal access</th>
                <th>Account</th>
                <th aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {error && (
                <tr>
                  <td colSpan={6}>
                    <div className="banner banner--error">
                      {error.message}{' '}
                      <button type="button" className="link" onClick={reload}>
                        Retry
                      </button>
                    </div>
                  </td>
                </tr>
              )}
              {!error && loading && users.length === 0 && <SkeletonRows cols={6} />}
              {!error && !loading && users.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <EmptyState title="No users match">Try a different search or filter.</EmptyState>
                  </td>
                </tr>
              )}
              {users.map((u) => (
                <tr key={u.id} onClick={() => setOpenId(u.id)} className={u.status !== 'ACTIVE' ? 'is-dim' : ''}>
                  <td>
                    <div className="person">
                      <Avatar name={u.full_name} />
                      <div className="person__text">
                        <button type="button" className="person__name link-plain" onClick={() => setOpenId(u.id)}>
                          {u.full_name} <SourceBadge source={u.source} />
                          {u.removed_from_ems && (
                            <span className="badge badge--muted" title="The HRMS deleted this employee. You can delete the user here.">
                              Removed from HRMS
                            </span>
                          )}
                        </button>
                        <span className="person__sub">
                          {u.email}
                          {u.staff_id && ` · ${u.staff_id}`}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div>{u.dept_name ?? <span className="muted">—</span>}</div>
                    <div className="muted small">{u.designation_name}</div>
                  </td>
                  <td>
                    <ProjectChips projects={u.projects} />
                    <div className="muted small">{[u.company?.name, u.client?.name].filter(Boolean).join(' · ') || u.deployed_location}</div>
                  </td>
                  <td>
                    <div className="access-chips">
                      {u.portal_access.length === 0 && <span className="muted small">None</span>}
                      {u.portal_access.map((a) => (
                        <span
                          key={a.portal_code}
                          className={`access-chip ${a.is_active && u.status === 'ACTIVE' ? 'is-on' : 'is-off'}`}
                          title={`${a.portal_name}: ${a.is_active ? 'ACTIVE' : 'INACTIVE'} · ${a.role_code}`}
                        >
                          {a.portal_name}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <StatusBadge active={u.status === 'ACTIVE'} />
                  </td>
                  <td className="col-chevron">
                    <Icon name="chevronRight" className="muted" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager meta={meta} page={filters.page} loading={loading} onPage={(p) => setFilters((f) => ({ ...f, page: p }))} />
      </section>

      <Modal variant="drawer" open={Boolean(openUser)} onClose={() => setOpenId(null)} title={openUser?.full_name ?? ''} subtitle={openUser?.email}>
        {openUser && (
          <UserProfile
            user={openUser}
            portals={portals ?? []}
            isPending={isPending}
            onChange={async (portal, patch) => {
              await updateAccess(openUser, portal, patch);
              reloadPortals();
            }}
            onDelete={() => setDeleting(openUser)}
          />
        )}
      </Modal>

      {/* key: a fresh dialog (no old message) for every user */}
      <DeleteUserDialog
        key={deleting?.id ?? 'none'}
        user={deleting}
        onClose={() => setDeleting(null)}
        notify={notify}
        onDeleted={(user) => {
          setDeleting(null);
          setOpenId(null);
          notify({ tone: 'success', text: `${user.full_name} deleted. Portals were told to remove their access.` });
          reload();
          reloadPortals();
        }}
        onAccessOff={(user) => {
          replaceUser(user);
          reloadPortals();
        }}
      />

      <BulkDeleteDialog
        key={bulkOpen ? 'open' : 'closed'}
        open={bulkOpen}
        count={removedCount}
        onClose={() => setBulkOpen(false)}
        onDone={(res) => {
          setBulkOpen(false);
          notify({
            tone: res.errors.length ? 'error' : 'success',
            text: `${res.deleted} user${res.deleted === 1 ? '' : 's'} deleted.${res.errors.length ? ` ${res.errors.length} could not be deleted: ${res.errors.map((e) => e.full_name).join(', ')}.` : ''}`,
          });
          setOpenId(null);
          reload();
          reloadPortals();
        }}
      />

      <CreateUserDialog
        open={creating}
        portals={portals ?? []}
        departments={departments.data ?? []}
        designations={designations.data ?? []}
        projects={projects}
        onClose={() => setCreating(false)}
        onCreated={(user) => {
          setCreating(false);
          notify({ tone: 'success', text: `${user.full_name} created as a Direct SaaS user.` });
          reload();
          reloadPortals();
        }}
      />
    </div>
  );
}

function UserProfile({ user, portals, isPending, onChange, onDelete }) {
  const ems = user.source === 'EMS';
  return (
    <div className="profile">
      <div className="profile__hero">
        <Avatar name={user.full_name} size={56} />
        <div>
          <div className="profile__badges">
            <SourceBadge source={user.source} />
            <StatusBadge active={user.status === 'ACTIVE'} labels={['Account active', 'Account inactive']} />
          </div>
          {ems && <p className="muted small">Profile is managed in EMS (employee #{user.ems_user_id}) and updates automatically.</p>}
        </div>
      </div>

      <dl className="kv kv--grid">
        <div>
          <dt>Staff ID</dt>
          <dd>{user.staff_id ?? '—'}</dd>
        </div>
        <div>
          <dt>Department</dt>
          <dd>{user.dept_name ?? '—'}</dd>
        </div>
        <div>
          <dt>Designation</dt>
          <dd>{user.designation_name ?? '—'}</dd>
        </div>
        <div>
          <dt>Company</dt>
          <dd>{user.company?.name ?? '—'}</dd>
        </div>
        <div>
          <dt>Client</dt>
          <dd>{user.client?.name ?? '—'}</dd>
        </div>
        <div>
          <dt>Joined</dt>
          <dd>{user.joining_date ?? '—'}{user.exit_date ? ` · left ${user.exit_date}` : ''}</dd>
        </div>
        <div>
          <dt>Location</dt>
          <dd>{user.deployed_location ?? '—'}</dd>
        </div>
        <div>
          <dt title="Informational only; never grants portal access">EMS role</dt>
          <dd>{user.ems_role_name ?? '—'}</dd>
        </div>
      </dl>

      <h3 className="section-title">Projects</h3>
      {user.projects?.length ? (
        <ul className="project-list">
          {user.projects.map((p) => (
            <li key={p.id} className={p.is_active ? '' : 'is-dim'}>
              <strong>{p.title}</strong>
              <span className={`project-role project-role--${p.role}`}>{PROJECT_ROLE_LABEL[p.role] ?? p.role}</span>
              {!p.is_active && <span className="muted small"> · no longer in EMS</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Not on any project.</p>
      )}

      <h3 className="section-title">Portal access</h3>
      {user.status !== 'ACTIVE' && (
        <div className="callout callout--warn">
          <Icon name="alert" />
          <span>This account is inactive in EMS, so every portal is blocked. The settings below come back when EMS reactivates the account.</span>
        </div>
      )}
      {portals.length === 0 ? (
        <p className="muted">No portals yet. Add one under Portals.</p>
      ) : (
        <div className="pac-list">
          {portals.map((p) => (
            <PortalAccessControl
              key={p.portal_code}
              user={user}
              portal={p}
              access={user.portal_access.find((a) => a.portal_code === p.portal_code)}
              pending={isPending(user.id, p.portal_code)}
              onChange={(patch) => onChange(p, patch)}
            />
          ))}
        </div>
      )}

      {!user.is_admin && (
        <>
          <h3 className="section-title">Delete user</h3>
          <div className="setting-row">
            <p className="muted small">
              {!ems
                ? 'Removes this user and their portal access permanently. Portals are told to remove their access first.'
                : user.removed_from_ems
                  ? 'The HRMS has deleted this employee. Deleting here removes the user and their portal access permanently.'
                  : 'EMS users can only be deleted here after they are deleted in the HRMS.'}
            </p>
            <button type="button" className="btn btn--danger btn--sm" onClick={onDelete}>
              <Icon name="trash" size={14} /> Delete
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Confirm and delete one user. When the HRMS still has an EMS user the server refuses (409 IN_EMS):
 * the dialog then explains why and offers to turn off all their portal access instead.
 */
function DeleteUserDialog({ user, onClose, onDeleted, onAccessOff, notify }) {
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(null); // server message when the HRMS still has them
  const [error, setError] = useState(null);

  const activePortals = (user?.portal_access ?? []).filter((a) => a.is_active).map((a) => a.portal_name);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api.deleteUser(user.id);
      onDeleted(user);
    } catch (err) {
      if (err.status === 409 && err.details?.reason === 'IN_EMS') setBlocked(err.message);
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function accessOff() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.revokeAllAccess(user.id);
      onAccessOff(res.user);
      notify({
        tone: 'success',
        text: res.turned_off.length ? `${user.full_name}: access turned off on ${res.turned_off.join(', ')}.` : `${user.full_name} had no active portal access.`,
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={Boolean(user)}
      onClose={onClose}
      title={blocked ? 'Cannot delete yet' : `Delete ${user?.full_name ?? ''}?`}
      subtitle={user?.email}
      width={480}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {blocked ? 'Close' : 'Cancel'}
          </button>
          {blocked ? (
            activePortals.length > 0 && (
              <button type="button" className="btn btn--primary" onClick={accessOff} disabled={busy}>
                Turn off all portal access
              </button>
            )
          ) : (
            <button type="button" className="btn btn--danger" onClick={remove} disabled={busy}>
              <Icon name="trash" size={14} /> {busy ? 'Deleting…' : 'Delete user'}
            </button>
          )}
        </>
      }
    >
      {error && <div className="banner banner--error">{error}</div>}
      {blocked ? (
        <>
          <div className="callout callout--warn">
            <Icon name="alert" />
            <span>{blocked}</span>
          </div>
          <p className="muted small">
            {activePortals.length > 0
              ? `Turning off access blocks them on ${activePortals.join(', ')} but keeps the user. When the HRMS deletes the employee, you can delete them here.`
              : 'They have no active portal access, so they cannot open any portal.'}
          </p>
        </>
      ) : (
        <>
          <p className="muted">
            This removes the user, their portal access and project links from the Identity Center. It cannot be undone.
          </p>
          <p className="muted small">
            {activePortals.length > 0
              ? `${activePortals.join(', ')} will be told to remove their access first. Those portals keep their own records (for example, Payroll marks the employee inactive).`
              : 'They have no active portal access.'}
          </p>
        </>
      )}
    </Modal>
  );
}

/** Delete every user the HRMS has deleted, in one go. */
function BulkDeleteDialog({ open, count, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      onDone(await api.deleteUsersRemovedFromEms());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Delete ${count} user${count === 1 ? '' : 's'} removed from HRMS?`}
      width={480}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn--danger" onClick={run} disabled={busy}>
            <Icon name="trash" size={14} /> {busy ? 'Deleting…' : 'Delete all'}
          </button>
        </>
      }
    >
      {error && <div className="banner banner--error">{error}</div>}
      <p className="muted">
        These EMS users were deleted in the HRMS. Their users, portal access and project links are removed from the Identity Center. It cannot be undone.
      </p>
      <p className="muted small">Portals that still give them access are told to remove it first. Admin accounts are never deleted.</p>
    </Modal>
  );
}

const PROJECT_ROLE_LABEL = { member: 'Member', manager: 'Manager', hr: 'HR' };

/** A user's projects in the list: first two, then "+N". */
function ProjectChips({ projects = [] }) {
  if (!projects.length) return <span className="muted">—</span>;
  const shown = projects.slice(0, 2);
  const rest = projects.length - shown.length;
  return (
    <div className="access-chips" title={projects.map((p) => `${p.title} (${PROJECT_ROLE_LABEL[p.role] ?? p.role})`).join('\n')}>
      {shown.map((p) => (
        <span key={p.id} className="access-chip is-on">
          {p.title}
          {p.role !== 'member' ? ` · ${PROJECT_ROLE_LABEL[p.role]}` : ''}
        </span>
      ))}
      {rest > 0 && <span className="access-chip">+{rest}</span>}
    </div>
  );
}
