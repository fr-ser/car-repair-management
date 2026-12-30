import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { NEW_ENTITY_ID } from '@/src/utils/routes';

/** The state of the table in the URL, see `useTableData` */
const TABLE_PARAMS = ['page', 'rows', 'search'];

/**
 * The dialog of an entity, which is open on `<listPath>/<id>` above the list on `listPath`.
 * Opening and closing it keeps the page and the search of the list.
 */
export default function useDetailsRoute(
  listPath: string,
  /** Further filters of the list in the URL, which an existing entity keeps too */
  filterParams: string[] = [],
) {
  const { id } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();

  const isNew = id === NEW_ENTITY_ID;

  const pathWith = (path: string, keptParams: string[]) => {
    const kept = [...new URLSearchParams(search)].filter(([name]) =>
      keptParams.includes(name),
    );
    return kept.length ? `${path}?${new URLSearchParams(kept)}` : path;
  };
  const allParams = [...TABLE_PARAMS, ...filterParams];

  return {
    isOpen: !!id,
    selectedId: id && !isNew ? Number(id) : undefined,
    open: (entityId: number) =>
      navigate(pathWith(`${listPath}/${entityId}`, allParams)),
    create: () =>
      navigate(pathWith(`${listPath}/${NEW_ENTITY_ID}`, TABLE_PARAMS)),
    // replaces the new entity in the history, so going back does not open an empty form
    onCreated: (entityId: number) =>
      navigate(pathWith(`${listPath}/${entityId}`, TABLE_PARAMS), {
        replace: true,
      }),
    // in the URL of a new entity these params are its first values (e.g. its client) and no filters
    close: () =>
      navigate(pathWith(listPath, isNew ? TABLE_PARAMS : allParams), {
        replace: true,
      }),
  };
}
