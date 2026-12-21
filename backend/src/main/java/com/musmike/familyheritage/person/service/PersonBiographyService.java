package com.musmike.familyheritage.person.service;

import com.musmike.familyheritage.activity.model.enums.ActivityActionType;
import com.musmike.familyheritage.activity.service.ActivityLogService;
import com.musmike.familyheritage.burial.model.Burial;
import com.musmike.familyheritage.burial.model.Grave;
import com.musmike.familyheritage.burial.repository.BurialRepository;
import com.musmike.familyheritage.common.model.DateDescriptor;
import com.musmike.familyheritage.common.model.enums.DateQualifier;
import com.musmike.familyheritage.common.model.enums.DateType;
import com.musmike.familyheritage.event.model.Event;
import com.musmike.familyheritage.event.repository.EventAttributeValueRepository;
import com.musmike.familyheritage.person.dto.AncestorTreeNodeDto;
import com.musmike.familyheritage.person.dto.BiographyPageDto;
import com.musmike.familyheritage.person.dto.ChildInFamilyDto;
import com.musmike.familyheritage.person.dto.ExternalIdDto;
import com.musmike.familyheritage.person.dto.OriginFamilyDto;
import com.musmike.familyheritage.person.dto.PersonBiographyDto;
import com.musmike.familyheritage.person.dto.PersonListItemDto;
import com.musmike.familyheritage.person.dto.PersonNameDto;
import com.musmike.familyheritage.person.dto.RawGedcomPersonViewDto;
import com.musmike.familyheritage.person.dto.RelatedPersonDto;
import com.musmike.familyheritage.person.dto.SpouseFamilyDto;
import com.musmike.familyheritage.person.model.Family;
import com.musmike.familyheritage.person.model.FamilyChild;
import com.musmike.familyheritage.person.model.Person;
import com.musmike.familyheritage.person.model.PersonExternalId;
import com.musmike.familyheritage.person.model.PersonGedcomData;
import com.musmike.familyheritage.person.model.enums.FamilyChildRelationshipType;
import com.musmike.familyheritage.person.model.enums.LifeState;
import com.musmike.familyheritage.person.model.enums.PersonSex;
import com.musmike.familyheritage.person.repository.FamilyChildRepository;
import com.musmike.familyheritage.person.repository.FamilyRepository;
import com.musmike.familyheritage.person.repository.PersonNameRepository;
import com.musmike.familyheritage.person.repository.PersonRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.Period;
import java.util.*;

@Service
@RequiredArgsConstructor
public class PersonBiographyService {

    private final PersonRepository personRepository;
    private final PersonNameRepository personNameRepository;
    private final FamilyRepository familyRepository;
    private final FamilyChildRepository familyChildRepository;
    private final BurialRepository burialRepository;
    private final EventAttributeValueRepository eventAttrValueRepository;
    private final ActivityLogService activityLogService;

    @Transactional
    public BiographyPageDto listPeople(
            String search,
            PersonSex sex,
            LifeState lifeState,
            boolean includeArchived,
            String sortBy,
            int page,
            int size
    ) {
        String normSearch = search != null ? search.trim().toLowerCase() : "";

        List<PersonListItemDto> filtered = personRepository.findAll().stream()
                .filter(p -> includeArchived || !Boolean.TRUE.equals(p.getIsArchived()))
                .filter(p -> sex == null
                        || p.getSex() == sex
                        || (sex == PersonSex.UNKNOWN && p.getSex() == null))
                .filter(p -> lifeState == null || p.getLifeState() == lifeState)
                .map(this::toListItemDto)
                .filter(item -> matchesSearch(item, normSearch))
                .sorted(buildComparator(sortBy))
                .toList();

        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, size);
        int totalElements = filtered.size();
        int totalPages = (int) Math.ceil((double) totalElements / safeSize);

        int fromIndex = Math.min(safePage * safeSize, totalElements);
        int toIndex = Math.min(fromIndex + safeSize, totalElements);
        List<PersonListItemDto> pageContent = filtered.subList(fromIndex, toIndex);

        return BiographyPageDto.builder()
                .content(pageContent)
                .page(safePage)
                .size(safeSize)
                .totalElements(totalElements)
                .totalPages(totalPages)
                .build();
    }

    @Transactional
    public PersonBiographyDto getBiography(Long personId, boolean isAdmin) {
        Person person = personRepository.findById(personId)
                .orElseThrow(() -> new IllegalArgumentException("Person not found: " + personId));

        DateDescriptor birthStart = person.getBirthEvent() != null ? person.getBirthEvent().getStartDate() : null;
        DateDescriptor birthEnd = person.getBirthEvent() != null ? person.getBirthEvent().getEndDate() : null;
        String birthPlace = extractLocationName(person.getBirthEvent());

        DateDescriptor deathStart = person.getDeathEvent() != null ? person.getDeathEvent().getStartDate() : null;
        DateDescriptor deathEnd = person.getDeathEvent() != null ? person.getDeathEvent().getEndDate() : null;
        String deathPlace = extractLocationName(person.getDeathEvent());

        String causeOfDeath = person.getDeathEvent() == null ? null :
                eventAttrValueRepository.findByEvent(person.getDeathEvent()).stream()
                        .map(eav -> eav.getAttributeDictionaryValue().getCode())
                        .findFirst()
                        .orElse(null);

        BurialSummaryInfo burialInfo = resolvePrimaryBurialInfo(person);
        AgeResult ageResult = calculateAge(person.getLifeState(), birthStart, deathStart);

        List<PersonNameDto> names = personNameRepository.findByPerson(person).stream()
                .map(n -> PersonNameDto.builder()
                        .id(n.getId())
                        .type(n.getType())
                        .givenName(n.getGivenName())
                        .surname(n.getSurname())
                        .current(Boolean.TRUE.equals(n.getIsCurrent()))
                        .build())
                .toList();

        List<OriginFamilyDto> originFamilies = new ArrayList<>();
        for (FamilyChild fc : familyChildRepository.findByChild(person)) {
            Family fam = fc.getFamily();
            List<RelatedPersonDto> siblings = fam.getChildren().stream()
                    .map(FamilyChild::getChild)
                    .filter(c -> !c.getId().equals(person.getId()))
                    .sorted(Comparator.comparing(Person::getId))
                    .map(this::toRelatedPersonDto)
                    .toList();

            originFamilies.add(OriginFamilyDto.builder()
                    .familyId(fam.getId())
                    .father(toRelatedPersonDto(fam.getHusband()))
                    .fatherRelationshipType(fc.getFatherRelationshipType())
                    .mother(toRelatedPersonDto(fam.getWife()))
                    .motherRelationshipType(fc.getMotherRelationshipType())
                    .siblings(siblings)
                    .build());
        }

        List<SpouseFamilyDto> spouseFamilies = new ArrayList<>();
        for (Family fam : familyRepository.findByHusbandOrWife(person, person)) {
            Person spouse = (fam.getHusband() != null && fam.getHusband().getId().equals(person.getId()))
                    ? fam.getWife()
                    : fam.getHusband();

            Event wedding = fam.getPrimaryWedding();
            String weddingDateText = wedding != null
                    ? formatEventDates(wedding.getStartDate(), wedding.getEndDate())
                    : null;
            String weddingPlace = extractLocationName(wedding);

            List<ChildInFamilyDto> children = fam.getChildren().stream()
                    .sorted(Comparator.comparing(c -> c.getChild().getId()))
                    .map(fc -> ChildInFamilyDto.builder()
                            .person(toRelatedPersonDto(fc.getChild()))
                            .fatherRelationshipType(fc.getFatherRelationshipType())
                            .motherRelationshipType(fc.getMotherRelationshipType())
                            .build())
                    .toList();

            spouseFamilies.add(SpouseFamilyDto.builder()
                    .familyId(fam.getId())
                    .spouse(toRelatedPersonDto(spouse))
                    .statusCode(fam.getStatus() != null ? fam.getStatus().getCode() : null)
                    .weddingDateText(weddingDateText)
                    .weddingPlace(weddingPlace)
                    .children(children)
                    .build());
        }

        RawGedcomPersonViewDto rawGedcomView = isAdmin ? buildRawGedcomView(person) : null;

        return PersonBiographyDto.builder()
                .id(person.getId())
                .givenName(person.getCachedGivenName())
                .surname(person.getCachedSurname())
                .sex(person.getSex())
                .lifeState(person.getLifeState())
                .archived(Boolean.TRUE.equals(person.getIsArchived()))
                .defaultProband(Boolean.TRUE.equals(person.getIsDefaultProband()))
                .birthYear(birthStart != null ? birthStart.getStartYear() : null)
                .birthDateText(formatEventDates(birthStart, birthEnd))
                .birthPlace(birthPlace)
                .deathYear(deathStart != null ? deathStart.getStartYear() : null)
                .deathDateText(formatEventDates(deathStart, deathEnd))
                .deathPlace(deathPlace)
                .causeOfDeath(causeOfDeath)
                .burialPlace(burialInfo.burialPlace())
                .burialGraveId(burialInfo.graveId())
                .age(ageResult.age())
                .ageApproximate(ageResult.approximate())
                .biographyContent(person.getBiographyContent())
                .names(names)
                .originFamilies(originFamilies)
                .spouseFamilies(spouseFamilies)
                .rawGedcomData(rawGedcomView)
                .avatarMediaId(person.getAvatarMedia() != null ? person.getAvatarMedia().getId() : null)
                .avatarMediaType(person.getAvatarMedia() != null ? person.getAvatarMedia().getMediaType().name() : null)
                .avatarCropX(person.getAvatarCropX())
                .avatarCropY(person.getAvatarCropY())
                .avatarCropZoom(person.getAvatarCropZoom())
                .build();
    }

    @Transactional
    public PersonBiographyDto updateBiographyContent(Long personId, String biographyContent, boolean isAdmin) {
        Person person = personRepository.findById(personId)
                .orElseThrow(() -> new IllegalArgumentException("Person not found: " + personId));

        String normalized = (biographyContent == null || biographyContent.isBlank())
                ? null
                : biographyContent.trim();

        person.setBiographyContent(normalized);
        personRepository.saveAndFlush(person);

        String fullName = ((person.getCachedGivenName() != null ? person.getCachedGivenName() : "") + " "
                + (person.getCachedSurname() != null ? person.getCachedSurname() : "")).trim();
        activityLogService.logActivity(
                ActivityActionType.PERSON_UPDATED,
                "Zaktualizowano życiorys osoby: " + fullName,
                "PERSON",
                person.getId()
        );

        return getBiography(personId, isAdmin);
    }

    @Transactional
    public PersonBiographyDto removePersonAvatar(Long personId, boolean isAdmin) {
        Person person = personRepository.findById(personId)
                .orElseThrow(() -> new IllegalArgumentException("Person not found: " + personId));

        person.setAvatarMedia(null);
        person.setAvatarCropX(50);
        person.setAvatarCropY(50);
        person.setAvatarCropZoom(1.0);
        personRepository.saveAndFlush(person);

        String fullName = ((person.getCachedGivenName() != null ? person.getCachedGivenName() : "") + " "
                + (person.getCachedSurname() != null ? person.getCachedSurname() : "")).trim();
        activityLogService.logActivity(
                ActivityActionType.PERSON_UPDATED,
                "Usunięto portret profilu osoby: " + fullName,
                "PERSON",
                person.getId()
        );

        return getBiography(personId, isAdmin);
    }

    @Transactional
    public AncestorTreeNodeDto getAncestorTree(Long rootPersonId, int maxGenerations) {
        Person rootPerson = personRepository.findById(rootPersonId)
                .orElseThrow(() -> new IllegalArgumentException("Person not found: " + rootPersonId));

        int clampedGenerations = Math.clamp(maxGenerations, 1, 6);
        return buildAncestorNode(rootPerson, 1, clampedGenerations, null, null);
    }

    private AncestorTreeNodeDto buildAncestorNode(
            Person person,
            int currentGeneration,
            int maxGenerations,
            String weddingDateWithCoParent,
            String weddingPlaceWithCoParent
    ) {
        if (person == null) {
            return null;
        }

        Person bioFather = null;
        Person bioMother = null;
        Family bioParentsCommonFamily = null;

        for (FamilyChild fc : familyChildRepository.findByChild(person)) {
            Family fam = fc.getFamily();
            boolean isBioFatherHere = fc.getFatherRelationshipType() == FamilyChildRelationshipType.BIOLOGICAL
                    && fam.getHusband() != null;
            boolean isBioMotherHere = fc.getMotherRelationshipType() == FamilyChildRelationshipType.BIOLOGICAL
                    && fam.getWife() != null;

            if (isBioFatherHere && bioFather == null) {
                bioFather = fam.getHusband();
            }
            if (isBioMotherHere && bioMother == null) {
                bioMother = fam.getWife();
            }
            if (isBioFatherHere && isBioMotherHere && bioParentsCommonFamily == null) {
                bioParentsCommonFamily = fam;
            }
        }

        boolean hasMoreAncestors = (bioFather != null || bioMother != null);

        AncestorTreeNodeDto fatherNode = null;
        AncestorTreeNodeDto motherNode = null;

        if (currentGeneration < maxGenerations) {
            String parentsWeddingDate = null;
            String parentsWeddingPlace = null;
            if (bioParentsCommonFamily != null && bioParentsCommonFamily.getPrimaryWedding() != null) {
                Event wedding = bioParentsCommonFamily.getPrimaryWedding();
                parentsWeddingDate = formatEventDates(wedding.getStartDate(), wedding.getEndDate());
                parentsWeddingPlace = extractLocationName(wedding);
            }

            fatherNode = buildAncestorNode(
                    bioFather, currentGeneration + 1, maxGenerations, parentsWeddingDate, parentsWeddingPlace
            );
            motherNode = buildAncestorNode(
                    bioMother, currentGeneration + 1, maxGenerations, parentsWeddingDate, parentsWeddingPlace
            );
        }

        List<RelatedPersonDto> biologicalChildren = currentGeneration == 1
                ? findBiologicalChildrenForTree(person)
                : List.of();

        DateDescriptor birthStart = person.getBirthEvent() != null ? person.getBirthEvent().getStartDate() : null;
        DateDescriptor birthEnd = person.getBirthEvent() != null ? person.getBirthEvent().getEndDate() : null;
        DateDescriptor deathStart = person.getDeathEvent() != null ? person.getDeathEvent().getStartDate() : null;
        DateDescriptor deathEnd = person.getDeathEvent() != null ? person.getDeathEvent().getEndDate() : null;

        String causeOfDeath = person.getDeathEvent() == null ? null :
                eventAttrValueRepository.findByEvent(person.getDeathEvent()).stream()
                        .map(eav -> eav.getAttributeDictionaryValue().getCode())
                        .findFirst()
                        .orElse(null);

        BurialSummaryInfo burialInfo = resolvePrimaryBurialInfo(person);
        AgeResult ageResult = calculateAge(person.getLifeState(), birthStart, deathStart);

        return AncestorTreeNodeDto.builder()
                .id(person.getId())
                .givenName(person.getCachedGivenName())
                .surname(person.getCachedSurname())
                .sex(person.getSex())
                .lifeState(person.getLifeState())
                .archived(Boolean.TRUE.equals(person.getIsArchived()))
                .privateRecord(false)
                .birthYear(birthStart != null ? birthStart.getStartYear() : null)
                .birthDateText(formatEventDates(birthStart, birthEnd))
                .birthPlace(extractLocationName(person.getBirthEvent()))
                .deathYear(deathStart != null ? deathStart.getStartYear() : null)
                .deathDateText(formatEventDates(deathStart, deathEnd))
                .deathPlace(extractLocationName(person.getDeathEvent()))
                .causeOfDeath(causeOfDeath)
                .burialPlace(burialInfo.burialPlace())
                .burialGraveId(burialInfo.graveId())
                .weddingDateText(weddingDateWithCoParent)
                .weddingPlace(weddingPlaceWithCoParent)
                .age(ageResult.age())
                .ageApproximate(ageResult.approximate())
                .hasMoreAncestors(hasMoreAncestors)
                .father(fatherNode)
                .mother(motherNode)
                .children(biologicalChildren)
                .avatarMediaId(person.getAvatarMedia() != null ? person.getAvatarMedia().getId() : null)
                .avatarMediaType(person.getAvatarMedia() != null ? person.getAvatarMedia().getMediaType().name() : null)
                .avatarCropX(person.getAvatarCropX())
                .avatarCropY(person.getAvatarCropY())
                .avatarCropZoom(person.getAvatarCropZoom())
                .build();
    }

    private record BurialSummaryInfo(String burialPlace, Long graveId) {}

    private BurialSummaryInfo resolvePrimaryBurialInfo(Person person) {
        List<Burial> burials = burialRepository.findByPerson(person);
        Burial primary = burials.stream()
                .filter(b -> Boolean.TRUE.equals(b.getIsCurrent()))
                .findFirst()
                .orElseGet(() -> burials.isEmpty() ? null : burials.getFirst());

        if (primary == null) {
            return new BurialSummaryInfo(null, null);
        }

        Grave grave = primary.getGrave();
        Long graveId = grave != null ? grave.getId() : null;
        if (grave != null && grave.getCemetery() != null) {
            return new BurialSummaryInfo(grave.getCemetery().getName(), graveId);
        }
        return new BurialSummaryInfo(primary.getPlaceDescription(), graveId);
    }

    private List<RelatedPersonDto> findBiologicalChildrenForTree(Person parent) {
        List<RelatedPersonDto> result = new ArrayList<>();
        Set<Long> seenChildIds = new HashSet<>();

        for (Family fam : familyRepository.findByHusbandOrWife(parent, parent)) {
            boolean isFather = fam.getHusband() != null && fam.getHusband().getId().equals(parent.getId());
            boolean isMother = fam.getWife() != null && fam.getWife().getId().equals(parent.getId());

            for (FamilyChild fc : fam.getChildren()) {
                boolean isBiologicalToParent =
                        (isFather && fc.getFatherRelationshipType() == FamilyChildRelationshipType.BIOLOGICAL)
                                || (isMother && fc.getMotherRelationshipType() == FamilyChildRelationshipType.BIOLOGICAL);

                if (isBiologicalToParent && seenChildIds.add(fc.getChild().getId())) {
                    result.add(toRelatedPersonDto(fc.getChild()));
                }
            }
        }
        result.sort(Comparator.comparing(RelatedPersonDto::getId));
        return result;
    }

    private PersonListItemDto toListItemDto(Person person) {
        DateDescriptor birthStart = person.getBirthEvent() != null ? person.getBirthEvent().getStartDate() : null;
        DateDescriptor birthEnd = person.getBirthEvent() != null ? person.getBirthEvent().getEndDate() : null;
        DateDescriptor deathStart = person.getDeathEvent() != null ? person.getDeathEvent().getStartDate() : null;
        DateDescriptor deathEnd = person.getDeathEvent() != null ? person.getDeathEvent().getEndDate() : null;

        AgeResult ageResult = calculateAge(person.getLifeState(), birthStart, deathStart);

        return PersonListItemDto.builder()
                .id(person.getId())
                .givenName(person.getCachedGivenName())
                .surname(person.getCachedSurname())
                .sex(person.getSex())
                .lifeState(person.getLifeState())
                .archived(Boolean.TRUE.equals(person.getIsArchived()))
                .defaultProband(Boolean.TRUE.equals(person.getIsDefaultProband()))
                .birthYear(birthStart != null ? birthStart.getStartYear() : null)
                .birthDateText(formatEventDates(birthStart, birthEnd))
                .birthPlace(extractLocationName(person.getBirthEvent()))
                .deathYear(deathStart != null ? deathStart.getStartYear() : null)
                .deathDateText(formatEventDates(deathStart, deathEnd))
                .deathPlace(extractLocationName(person.getDeathEvent()))
                .age(ageResult.age())
                .ageApproximate(ageResult.approximate())
                .avatarMediaId(person.getAvatarMedia() != null ? person.getAvatarMedia().getId() : null)
                .avatarMediaType(person.getAvatarMedia() != null ? person.getAvatarMedia().getMediaType().name() : null)
                .avatarCropX(person.getAvatarCropX())
                .avatarCropY(person.getAvatarCropY())
                .avatarCropZoom(person.getAvatarCropZoom())
                .build();
    }

    private RelatedPersonDto toRelatedPersonDto(Person person) {
        if (person == null) {
            return null;
        }
        DateDescriptor birthStart = person.getBirthEvent() != null ? person.getBirthEvent().getStartDate() : null;
        DateDescriptor deathStart = person.getDeathEvent() != null ? person.getDeathEvent().getStartDate() : null;

        return RelatedPersonDto.builder()
                .id(person.getId())
                .givenName(person.getCachedGivenName())
                .surname(person.getCachedSurname())
                .sex(person.getSex())
                .lifeState(person.getLifeState())
                .birthYear(birthStart != null ? birthStart.getStartYear() : null)
                .deathYear(deathStart != null ? deathStart.getStartYear() : null)
                .archived(Boolean.TRUE.equals(person.getIsArchived()))
                .privateRecord(false)
                .avatarMediaId(person.getAvatarMedia() != null ? person.getAvatarMedia().getId() : null)
                .avatarMediaType(person.getAvatarMedia() != null ? person.getAvatarMedia().getMediaType().name() : null)
                .avatarCropX(person.getAvatarCropX())
                .avatarCropY(person.getAvatarCropY())
                .avatarCropZoom(person.getAvatarCropZoom())
                .build();
    }

    private RawGedcomPersonViewDto buildRawGedcomView(Person person) {
        PersonGedcomData gd = person.getGedcomData();
        List<ExternalIdDto> extIds = person.getExternalIds().stream()
                .sorted(Comparator.comparing(PersonExternalId::getSourceSystem))
                .map(e -> new ExternalIdDto(e.getSourceSystem(), e.getUidValue()))
                .toList();

        if (gd == null && extIds.isEmpty()) {
            return null;
        }

        return RawGedcomPersonViewDto.builder()
                .gedRefId(gd != null ? gd.getGedRefId() : null)
                .gedUid(gd != null ? gd.getGedUid() : null)
                .rawGivenName(gd != null ? gd.getRawGivenName() : null)
                .rawSurname(gd != null ? gd.getRawSurname() : null)
                .rawSex(gd != null ? gd.getRawSex() : null)
                .rawDeathIndicated(gd != null ? gd.getRawDeathIndicated() : null)
                .rawBirthDate(gd != null ? gd.getRawBirthDate() : null)
                .rawBirthPlace(gd != null ? gd.getRawBirthPlace() : null)
                .rawDeathDate(gd != null ? gd.getRawDeathDate() : null)
                .rawDeathPlace(gd != null ? gd.getRawDeathPlace() : null)
                .rawCauseOfDeath(gd != null ? gd.getRawCauseOfDeath() : null)
                .rawBurialPlace(gd != null ? gd.getRawBurialPlace() : null)
                .lastImportedAt(gd != null ? gd.getLastImportedAt() : null)
                .externalIds(extIds)
                .build();
    }

    private boolean matchesSearch(PersonListItemDto item, String normSearch) {
        if (normSearch.isEmpty()) {
            return true;
        }
        String full = ((item.getGivenName() != null ? item.getGivenName() : "") + " "
                + (item.getSurname() != null ? item.getSurname() : "") + " "
                + (item.getBirthPlace() != null ? item.getBirthPlace() : "") + " "
                + (item.getDeathPlace() != null ? item.getDeathPlace() : "")).toLowerCase();
        return full.contains(normSearch);
    }

    private String blankToNull(String val) {
        return (val == null || val.isBlank()) ? null : val.trim();
    }

    private Comparator<PersonListItemDto> buildComparator(String sortBy) {
        String mode = sortBy != null ? sortBy.trim().toUpperCase() : "SURNAME_ASC";
        Comparator<String> nullSafeStrAsc = Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER);
        Comparator<String> nullSafeStrDesc = Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER.reversed());
        Comparator<Integer> nullSafeIntAsc = Comparator.nullsLast(Integer::compareTo);
        Comparator<Integer> nullSafeIntDesc = Comparator.nullsLast(Comparator.reverseOrder());

        // People with neither surname nor givenName always go to the very end
        Comparator<PersonListItemDto> unnamedLast = Comparator.comparingInt(
                p -> (blankToNull(p.getSurname()) == null && blankToNull(p.getGivenName()) == null) ? 1 : 0
        );

        return switch (mode) {
            case "SURNAME_DESC" -> unnamedLast
                    .thenComparing(p -> blankToNull(p.getSurname()), nullSafeStrDesc)
                    .thenComparing(p -> blankToNull(p.getGivenName()), nullSafeStrAsc)
                    .thenComparingLong(PersonListItemDto::getId);
            case "GIVEN_NAME_ASC" -> unnamedLast
                    .thenComparing(p -> blankToNull(p.getGivenName()), nullSafeStrAsc)
                    .thenComparing(p -> blankToNull(p.getSurname()), nullSafeStrAsc)
                    .thenComparingLong(PersonListItemDto::getId);
            case "BIRTH_DATE_ASC" -> Comparator
                    .comparing(PersonListItemDto::getBirthYear, nullSafeIntAsc)
                    .thenComparing(p -> blankToNull(p.getSurname()), nullSafeStrAsc)
                    .thenComparing(p -> blankToNull(p.getGivenName()), nullSafeStrAsc);
            case "BIRTH_DATE_DESC" -> Comparator
                    .comparing(PersonListItemDto::getBirthYear, nullSafeIntDesc)
                    .thenComparing(p -> blankToNull(p.getSurname()), nullSafeStrAsc)
                    .thenComparing(p -> blankToNull(p.getGivenName()), nullSafeStrAsc);
            case "DEATH_DATE_ASC" -> Comparator
                    .comparing(PersonListItemDto::getDeathYear, nullSafeIntAsc)
                    .thenComparing(p -> blankToNull(p.getSurname()), nullSafeStrAsc)
                    .thenComparing(p -> blankToNull(p.getGivenName()), nullSafeStrAsc);
            case "DEATH_DATE_DESC" -> Comparator
                    .comparing(PersonListItemDto::getDeathYear, nullSafeIntDesc)
                    .thenComparing(p -> blankToNull(p.getSurname()), nullSafeStrAsc)
                    .thenComparing(p -> blankToNull(p.getGivenName()), nullSafeStrAsc);
            default -> unnamedLast
                    .thenComparing(p -> blankToNull(p.getSurname()), nullSafeStrAsc)
                    .thenComparing(p -> blankToNull(p.getGivenName()), nullSafeStrAsc)
                    .thenComparingLong(PersonListItemDto::getId);
        };
    }

    private record AgeResult(Integer age, boolean approximate) {}

    private AgeResult calculateAge(LifeState lifeState, DateDescriptor birth, DateDescriptor death) {
        if (birth == null || birth.getStartYear() == null) {
            return new AgeResult(null, false);
        }

        boolean birthExact = birth.getDateType() == DateType.SINGLE
                && birth.getStartQualifier() == DateQualifier.EXACT
                && birth.getStartMonth() != null
                && birth.getStartDay() != null;

        if (lifeState == LifeState.DECEASED) {
            if (death == null || death.getStartYear() == null || death.getStartYear() < birth.getStartYear()) {
                return new AgeResult(null, false);
            }
            boolean deathExact = death.getDateType() == DateType.SINGLE
                    && death.getStartQualifier() == DateQualifier.EXACT
                    && death.getStartMonth() != null
                    && death.getStartDay() != null;

            if (birthExact && deathExact) {
                LocalDate bDate = LocalDate.of(birth.getStartYear(), birth.getStartMonth(), birth.getStartDay());
                LocalDate dDate = LocalDate.of(death.getStartYear(), death.getStartMonth(), death.getStartDay());
                if (!dDate.isBefore(bDate)) {
                    return new AgeResult(Period.between(bDate, dDate).getYears(), false);
                }
            }
            boolean isApprox = (birth.getStartQualifier() != null && birth.getStartQualifier() != DateQualifier.EXACT)
                    || (death.getStartQualifier() != null && death.getStartQualifier() != DateQualifier.EXACT)
                    || birth.getDateType() == DateType.RANGE
                    || death.getDateType() == DateType.RANGE;
            return new AgeResult(death.getStartYear() - birth.getStartYear(), isApprox);
        }

        if (lifeState == LifeState.LIVING) {
            LocalDate today = LocalDate.now();
            if (birth.getStartYear() > today.getYear()) {
                return new AgeResult(null, false);
            }
            if (birthExact) {
                LocalDate bDate = LocalDate.of(birth.getStartYear(), birth.getStartMonth(), birth.getStartDay());
                if (!today.isBefore(bDate)) {
                    return new AgeResult(Period.between(bDate, today).getYears(), false);
                }
            }
            boolean isApprox = birth.getStartQualifier() != null && birth.getStartQualifier() != DateQualifier.EXACT;
            return new AgeResult(today.getYear() - birth.getStartYear(), isApprox);
        }

        return new AgeResult(null, false);
    }

    private String formatEventDates(DateDescriptor start, DateDescriptor end) {
        if (start == null && end == null) {
            return null;
        }
        if (start != null && end != null) {
            return "od " + formatSingleDescriptor(start) + " do " + formatSingleDescriptor(end);
        }
        if (start != null) {
            return formatSingleDescriptor(start);
        }
        return "do " + formatSingleDescriptor(end);
    }

    private String formatSingleDescriptor(DateDescriptor dd) {
        if (dd.getDateType() == DateType.FREE_TEXT) {
            return dd.getFreeText();
        }
        if (dd.getDateType() == DateType.RANGE) {
            String d1 = formatYmd(dd.getStartYear(), dd.getStartMonth(), dd.getStartDay());
            String d2 = formatYmd(dd.getEndYear(), dd.getEndMonth(), dd.getEndDay());
            return "między " + d1 + " a " + d2;
        }
        String base = formatYmd(dd.getStartYear(), dd.getStartMonth(), dd.getStartDay());
        if (base.isEmpty()) {
            return null;
        }
        if (dd.getStartQualifier() == null || dd.getStartQualifier() == DateQualifier.EXACT) {
            return base;
        }
        return switch (dd.getStartQualifier()) {
            case ABOUT, ESTIMATED, CALCULATED -> "ok. " + base;
            case BEFORE -> "przed " + base;
            case AFTER -> "po " + base;
            case EXACT -> base;
        };
    }

    private String formatYmd(Integer y, Integer m, Integer d) {
        if (y == null) return "";
        if (m != null && d != null) {
            return String.format("%02d.%02d.%d", d, m, y);
        }
        if (m != null) {
            return String.format("%02d.%d", m, y);
        }
        return String.valueOf(y);
    }

    private String extractLocationName(Event event) {
        if (event == null || event.getMainLocation() == null) {
            return null;
        }
        return event.getMainLocation().getName();
    }

    @Transactional
    public Optional<PersonListItemDto> getDefaultProband() {
        Optional<Person> explicitDefault = personRepository.findFirstByIsDefaultProbandTrue();
        if (explicitDefault.isPresent()) {
            return explicitDefault.map(this::toListItemDto);
        }
        return personRepository.findByIsArchivedFalse().stream()
                .min(Comparator.comparing(Person::getId))
                .map(this::toListItemDto);
    }

    @Transactional
    public PersonListItemDto setDefaultProband(Long personId) {
        Person target = personRepository.findById(personId)
                .orElseThrow(() -> new IllegalArgumentException("Person not found: " + personId));

        personRepository.findFirstByIsDefaultProbandTrue().ifPresent(prev -> {
            prev.setIsDefaultProband(false);
            personRepository.save(prev);
        });
        personRepository.flush();

        target.setIsDefaultProband(true);
        target = personRepository.saveAndFlush(target);

        String fullName = ((target.getCachedGivenName() != null ? target.getCachedGivenName() : "") + " "
                + (target.getCachedSurname() != null ? target.getCachedSurname() : "")).trim();
        activityLogService.logActivity(
                ActivityActionType.DEFAULT_PROBAND_SET,
                "Ustawiono głównego probanta drzewa: " + fullName,
                "PERSON",
                target.getId()
        );

        return toListItemDto(target);
    }
}
