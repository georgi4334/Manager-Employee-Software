export interface PeopleParams {
  q: string;
  categoryId: string;
  skillId: string;
  minLevel: string;
  page: number;
}

/** Everything under "skills" is user data: signing out removes it (see clearSession). */
export const skillKeys = {
  all: ['skills'] as const,
  catalog: ['skills', 'catalog'] as const,
  people: (params: PeopleParams) => ['skills', 'people', params] as const,
  person: (id: string) => ['skills', 'person', id] as const,
  changeLevel: (employeeId: string) => ['skills', 'changeLevel', employeeId] as const,
};
