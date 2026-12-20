import api from './axiosInstance';
import type {
  AncestorTreeNodeDto,
  BiographyListQueryParams,
  BiographyPageDto,
  PersonBiographyDto,
  PersonListItemDto,
} from '../types/biography';

export const biographyApi = {
  listPeople: async (params: BiographyListQueryParams): Promise<BiographyPageDto> => {
    const cleanParams: Record<string, string | number | boolean> = {};
    if (params.search && params.search.trim() !== '') {
      cleanParams.search = params.search.trim();
    }
    if (params.sex && params.sex !== 'ALL') {
      cleanParams.sex = params.sex;
    }
    if (params.lifeState && params.lifeState !== 'ALL') {
      cleanParams.lifeState = params.lifeState;
    }
    if (params.includeArchived !== undefined) {
      cleanParams.includeArchived = params.includeArchived;
    }
    if (params.sortBy) {
      cleanParams.sortBy = params.sortBy;
    }
    if (params.page !== undefined) {
      cleanParams.page = params.page;
    }
    if (params.size !== undefined) {
      cleanParams.size = params.size;
    }

    const response = await api.get<BiographyPageDto>('/people', {
      params: cleanParams,
    });
    return response.data;
  },

  getBiography: async (personId: number): Promise<PersonBiographyDto> => {
    const response = await api.get<PersonBiographyDto>(`/people/${String(personId)}`);
    return response.data;
  },

  updateBiographyContent: async (
    personId: number,
    biographyContent: string | null
  ): Promise<PersonBiographyDto> => {
    const response = await api.put<PersonBiographyDto>(
      `/people/${String(personId)}/biography-content`,
      { biographyContent }
    );
    return response.data;
  },

  removeAvatar: async (personId: number): Promise<PersonBiographyDto> => {
    const response = await api.delete<PersonBiographyDto>(
      `/people/${String(personId)}/avatar`
    );
    return response.data;
  },

  getAncestorTree: async (
    personId: number,
    generations = 3
  ): Promise<AncestorTreeNodeDto> => {
    const response = await api.get<AncestorTreeNodeDto>(
      `/people/${String(personId)}/ancestor-tree`,
      { params: { generations } }
    );
    return response.data;
  },

  getDefaultProband: async (): Promise<PersonListItemDto | null> => {
    const response = await api.get<PersonListItemDto | ''>('/people/default-proband');
    if (response.status === 204 || !response.data) {
      return null;
    }
    return response.data;
  },

  setDefaultProband: async (personId: number): Promise<PersonListItemDto> => {
    const response = await api.put<PersonListItemDto>(
      `/people/${String(personId)}/default-proband`
    );
    return response.data;
  },
};
