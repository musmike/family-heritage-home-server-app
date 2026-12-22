package com.musmike.familyheritage.gedcom.service;

import com.musmike.familyheritage.activity.model.enums.ActivityActionType;
import com.musmike.familyheritage.activity.service.ActivityLogService;
import com.musmike.familyheritage.burial.model.Burial;
import com.musmike.familyheritage.burial.model.Grave;
import com.musmike.familyheritage.burial.repository.BurialRepository;
import com.musmike.familyheritage.burial.repository.CemeteryRepository;
import com.musmike.familyheritage.burial.repository.GraveRepository;
import com.musmike.familyheritage.common.model.DateDescriptor;
import com.musmike.familyheritage.common.model.Location;
import com.musmike.familyheritage.common.model.UserCode;
import com.musmike.familyheritage.common.model.enums.CodeCategory;
import com.musmike.familyheritage.common.repository.DateDescriptorRepository;
import com.musmike.familyheritage.common.repository.LocationRepository;
import com.musmike.familyheritage.common.repository.UserCodeRepository;
import com.musmike.familyheritage.event.model.AttributeDefinition;
import com.musmike.familyheritage.event.model.AttributeDictionaryValue;
import com.musmike.familyheritage.event.model.Event;
import com.musmike.familyheritage.event.model.EventAttributeValue;
import com.musmike.familyheritage.event.model.EventLocation;
import com.musmike.familyheritage.event.model.EventParentLink;
import com.musmike.familyheritage.event.model.EventParticipant;
import com.musmike.familyheritage.event.model.EventTypeParticipantRole;
import com.musmike.familyheritage.event.model.enums.DeathEventAttributeDefinition;
import com.musmike.familyheritage.event.model.enums.EventParticipantRole;
import com.musmike.familyheritage.event.model.enums.EventType;
import com.musmike.familyheritage.event.repository.AttributeDefinitionRepository;
import com.musmike.familyheritage.event.repository.AttributeDictionaryValueRepository;
import com.musmike.familyheritage.event.repository.EventAttributeValueRepository;
import com.musmike.familyheritage.event.repository.EventLocationRepository;
import com.musmike.familyheritage.event.repository.EventParticipantRepository;
import com.musmike.familyheritage.event.repository.EventRepository;
import com.musmike.familyheritage.event.repository.EventTypeParticipantRoleRepository;
import com.musmike.familyheritage.gedcom.dto.FamilyDecisionDto;
import com.musmike.familyheritage.gedcom.dto.IndividualDecisionDto;
import com.musmike.familyheritage.gedcom.dto.ParsedGedcomChildLinkDto;
import com.musmike.familyheritage.gedcom.dto.ParsedGedcomFamilyDto;
import com.musmike.familyheritage.gedcom.dto.ParsedGedcomFileDto;
import com.musmike.familyheritage.gedcom.dto.ParsedGedcomIndividualDto;
import com.musmike.familyheritage.gedcom.model.enums.AbsentPersonAction;
import com.musmike.familyheritage.gedcom.model.enums.DecisionAction;
import com.musmike.familyheritage.media.repository.MediaCollectionRepository;
import com.musmike.familyheritage.media.repository.MediaItemRepository;
import com.musmike.familyheritage.media.service.MediaStorageService;
import com.musmike.familyheritage.person.model.Family;
import com.musmike.familyheritage.person.model.FamilyChild;
import com.musmike.familyheritage.person.model.FamilyChildGedcomData;
import com.musmike.familyheritage.person.model.FamilyGedcomData;
import com.musmike.familyheritage.person.model.Person;
import com.musmike.familyheritage.person.model.PersonGedcomData;
import com.musmike.familyheritage.person.model.PersonName;
import com.musmike.familyheritage.person.model.enums.FamilyChildRelationshipType;
import com.musmike.familyheritage.person.model.enums.LifeState;
import com.musmike.familyheritage.person.model.enums.PersonNameType;
import com.musmike.familyheritage.person.model.enums.PersonSex;
import com.musmike.familyheritage.person.repository.FamilyChildRepository;
import com.musmike.familyheritage.person.repository.FamilyRepository;
import com.musmike.familyheritage.person.repository.PersonNameRepository;
import com.musmike.familyheritage.person.repository.PersonRepository;
import com.musmike.familyheritage.user.model.User;
import com.musmike.familyheritage.user.repository.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.BiConsumer;

@Service
@RequiredArgsConstructor
public class GedcomImportApplier {

    private final PersonRepository personRepository;
    private final FamilyRepository familyRepository;
    private final FamilyChildRepository familyChildRepository;
    private final EventRepository eventRepository;
    private final DateDescriptorRepository dateDescriptorRepository;
    private final LocationRepository locationRepository;
    private final UserCodeRepository userCodeRepository;
    private final EventTypeParticipantRoleRepository etprRepository;
    private final AttributeDefinitionRepository attrDefRepository;
    private final AttributeDictionaryValueRepository attrDictValueRepository;
    private final EventAttributeValueRepository eventAttrValueRepository;
    private final EventLocationRepository eventLocationRepository;
    private final CemeteryRepository cemeteryRepository;
    private final GraveRepository graveRepository;
    private final BurialRepository burialRepository;
    private final EventParticipantRepository eventParticipantRepository;
    private final PersonNameRepository personNameRepository;
    private final MediaItemRepository mediaItemRepository;
    private final MediaCollectionRepository mediaCollectionRepository;
    private final MediaStorageService mediaStorageService;
    private final GedcomDateParser dateParser;
    private final ActivityLogService activityLogService;
    private final UserRepository userRepository;

    @PersistenceContext
    private EntityManager entityManager;

    public record AppliedImportResult(
            Map<String, Long> resolvedPersonIds,
            Map<String, Long> resolvedFamilyIds
    ) {}

    @Transactional
    public AppliedImportResult applyImport(
            ParsedGedcomFileDto parsedFile,
            Map<String, IndividualDecisionDto> individualDecisions,
            Map<String, FamilyDecisionDto> familyDecisions,
            Map<Long, AbsentPersonAction> absentPersonDecisions
    ) {
        return applyImport(parsedFile, individualDecisions, familyDecisions, absentPersonDecisions, (progress, message) -> {});
    }

    @Transactional
    public AppliedImportResult applyImport(
            ParsedGedcomFileDto parsedFile,
            Map<String, IndividualDecisionDto> individualDecisions,
            Map<String, FamilyDecisionDto> familyDecisions,
            Map<Long, AbsentPersonAction> absentPersonDecisions,
            BiConsumer<Integer, String> progress
    ) {
        progress.accept(3, "Przygotowywanie zapisu");
        UserCode rolePrincipal = findSystemCode(
                CodeCategory.EVENT_PARTICIPANT_ROLE.name(),
                EventParticipantRole.PRINCIPAL.name()
        );
        UserCode typeBirth = findSystemCode(CodeCategory.EVENT_TYPE.name(), EventType.BIRTH.name());
        UserCode typeDeath = findSystemCode(CodeCategory.EVENT_TYPE.name(), EventType.DEATH.name());
        UserCode typeBurial = findSystemCode(CodeCategory.EVENT_TYPE.name(), EventType.BURIAL.name());
        UserCode typeWedding = findSystemCode(CodeCategory.EVENT_TYPE.name(), EventType.WEDDING.name());

        EventTypeParticipantRole birthRole = getEtprOrThrow(typeBirth, rolePrincipal);
        EventTypeParticipantRole deathRole = getEtprOrThrow(typeDeath, rolePrincipal);
        EventTypeParticipantRole burialRole = getEtprOrThrow(typeBurial, rolePrincipal);
        EventTypeParticipantRole weddingRole = getEtprOrThrow(typeWedding, rolePrincipal);

        AttributeDefinition causeOfDeathDef = attrDefRepository
                .findByUserCodeAndCode(typeDeath, DeathEventAttributeDefinition.CAUSE_OF_DEATH.name())
                .orElseThrow(() -> new IllegalStateException("Missing AttributeDefinition for CAUSE_OF_DEATH"));

        // 1. Apply Individuals and keep track of gedRefId -> saved Person ID
        Map<String, Long> resolvedGedRefToPersonId = new HashMap<>();
        Set<Long> activePersonIdsInImport = new HashSet<>();

        List<ParsedGedcomIndividualDto> individuals = parsedFile.getIndividuals();
        int individualIndex = 0;
        for (ParsedGedcomIndividualDto gedIndi : individuals) {
            IndividualDecisionDto decision = individualDecisions.get(gedIndi.getGedRefId());
            Person savedPerson = applyIndividual(
                    gedIndi,
                    decision,
                    parsedFile.getSourceSystem(),
                    birthRole,
                    deathRole,
                    burialRole,
                    causeOfDeathDef
            );
            resolvedGedRefToPersonId.put(gedIndi.getGedRefId(), savedPerson.getId());
            activePersonIdsInImport.add(savedPerson.getId());
            individualIndex++;
            if (individualIndex == individuals.size() || individualIndex % Math.max(1, individuals.size() / 100) == 0) {
                progress.accept(5 + (int) (40L * individualIndex / Math.max(1, individuals.size())),
                        "Zapisywanie osób: " + individualIndex + " z " + individuals.size());
            }
        }

        personRepository.flush();

        // 2. Apply Families and keep track of active Family IDs
        Map<String, Long> resolvedGedRefToFamilyId = new HashMap<>();
        Set<Long> activeFamilyIdsInImport = new HashSet<>();
        List<ParsedGedcomFamilyDto> families = parsedFile.getFamilies();
        int familyIndex = 0;
        for (ParsedGedcomFamilyDto gedFam : families) {
            FamilyDecisionDto decision = familyDecisions.get(gedFam.getGedRefId());
            Family savedFamily = applyFamily(
                    gedFam,
                    decision,
                    parsedFile.getSourceSystem(),
                    resolvedGedRefToPersonId,
                    weddingRole
            );
            if (savedFamily != null) {
                resolvedGedRefToFamilyId.put(gedFam.getGedRefId(), savedFamily.getId());
                activeFamilyIdsInImport.add(savedFamily.getId());
            }
            familyIndex++;
            if (familyIndex == families.size() || familyIndex % Math.max(1, families.size() / 100) == 0) {
                progress.accept(45 + (int) (40L * familyIndex / Math.max(1, families.size())),
                        "Zapisywanie rodzin: " + familyIndex + " z " + families.size());
            }
        }

        entityManager.flush();
        entityManager.clear();

        // 3. Delete families absent from the current import
        List<Family> familiesToDelete = familyRepository.findAll().stream()
                .filter(f -> !activeFamilyIdsInImport.contains(f.getId()))
                .toList();
        familyRepository.deleteAll(familiesToDelete);
        familyRepository.flush();
        progress.accept(88, "Porządkowanie rodzin");

        // 4. Process people absent from the current import (ARCHIVE vs DELETE)
        processAbsentPeople(activePersonIdsInImport, absentPersonDecisions);
        progress.accept(94, "Porządkowanie osób i powiązań");

        entityManager.flush();
        cleanUpOrphans();
        progress.accept(98, "Kończenie zapisu");

        return new AppliedImportResult(resolvedGedRefToPersonId, resolvedGedRefToFamilyId);
    }

    public List<String> getPersonDeletionBlockReasons(Person person) {
        List<String> reasons = new ArrayList<>();
        PersonGedcomData raw = person.getGedcomData();

        if (raw == null) {
            reasons.add("Person has no raw GEDCOM link (manually created or already archived)");
            return reasons;
        }

        boolean givenNameEdited = !Objects.equals(nullToEmpty(person.getCachedGivenName()), nullToEmpty(raw.getRawGivenName()));
        boolean surnameEdited = !Objects.equals(nullToEmpty(person.getCachedSurname()), nullToEmpty(raw.getRawSurname()));
        boolean sexEdited = person.getSex() != null && person.getSex() != mapGedcomSexToEnum(raw.getRawSex());
        LifeState expectedLifeState = Boolean.TRUE.equals(raw.getRawDeathIndicated()) ? LifeState.DECEASED : LifeState.LIVING;
        boolean lifeStateEdited = person.getLifeState() != null && person.getLifeState() != expectedLifeState;

        if (givenNameEdited || surnameEdited || sexEdited || lifeStateEdited) {
            reasons.add("Person has manually edited personal details");
        }

        if (isEventDateEdited(person.getBirthEvent(), raw.getRawBirthDate())
                || isEventPlaceEdited(person.getBirthEvent(), raw.getRawBirthPlace())) {
            reasons.add("Person has manually edited birth event details");
        }

        if (isEventDateEdited(person.getDeathEvent(), raw.getRawDeathDate())
                || isEventPlaceEdited(person.getDeathEvent(), raw.getRawDeathPlace())
                || isEventCauseEdited(person.getDeathEvent(), raw.getRawCauseOfDeath())) {
            reasons.add("Person has manually edited death event details");
        }

        List<Burial> personBurials = burialRepository.findByPerson(person);
        boolean burialEdited = personBurials.size() > 1
                || personBurials.stream().anyMatch(b -> isBurialOrGraveEdited(b, raw.getRawBurialPlace()));
        if (burialEdited) {
            reasons.add("Person has manually edited burial details");
        }

        List<PersonName> names = personNameRepository.findByPerson(person);
        boolean hasExtraNames = names.stream()
                .anyMatch(n -> !PersonNameType.BIRTH.name().equals(n.getType())) || names.size() > 1;
        if (hasExtraNames) {
            reasons.add("Person has additional custom names");
        }

        List<EventParticipant> participations = eventParticipantRepository.findByPerson(person);
        boolean hasCustomEvents = participations.stream().anyMatch(ep -> {
            String typeCode = ep.getEvent().getEventType().getCode();
            return !Set.of(
                    EventType.BIRTH.name(),
                    EventType.DEATH.name(),
                    EventType.BURIAL.name(),
                    EventType.WEDDING.name(),
                    EventType.WEDDING_CEREMONY.name()
            ).contains(typeCode);
        });
        if (hasCustomEvents) {
            reasons.add("Person participates in custom events");
        }

        if (person.getBiographyContent() != null && !person.getBiographyContent().isBlank()) {
            reasons.add("Person has a custom biography article");
        }

        return reasons;
    }

    private boolean isBurialOrGraveEdited(Burial burial, String oldRawBurialPlace) {
        if (burial == null) {
            return false;
        }
        if (burial.getGrave() != null && burial.getGrave().isCustomizedByAdmin()) {
            return true;
        }
        if (!Objects.equals(burial.getPlaceDescription(), oldRawBurialPlace)) {
            return true;
        }
        return isEventDateEdited(burial.getBurialEvent(), null);
    }

    private Person applyIndividual(
            ParsedGedcomIndividualDto gedIndi,
            IndividualDecisionDto decision,
            String sourceSystem,
            EventTypeParticipantRole birthRole,
            EventTypeParticipantRole deathRole,
            EventTypeParticipantRole burialRole,
            AttributeDefinition causeOfDeathDef
    ) {
        boolean isUpdate = decision != null
                && decision.getAction() == DecisionAction.MATCH
                && decision.getTargetPersonId() != null;

        Person person;
        PersonGedcomData oldSnapshot = null;

        if (isUpdate) {
            person = personRepository.findById(decision.getTargetPersonId())
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Target person not found: " + decision.getTargetPersonId()
                    ));
            person.setIsArchived(false);

            if (person.getGedcomData() != null) {
                oldSnapshot = copyPersonGedcomData(person.getGedcomData());
            } else {
                PersonGedcomData newGedData = new PersonGedcomData();
                newGedData.setPerson(person);
                person.setGedcomData(newGedData);
            }
        } else {
            person = new Person();
            PersonGedcomData newGedData = new PersonGedcomData();
            newGedData.setPerson(person);
            person.setGedcomData(newGedData);
        }

        person.addExternalId(gedIndi.getGedUid(), sourceSystem);

        boolean givenNameEdited = oldSnapshot != null
                && !Objects.equals(nullToEmpty(person.getCachedGivenName()), nullToEmpty(oldSnapshot.getRawGivenName()));
        boolean surnameEdited = oldSnapshot != null
                && !Objects.equals(nullToEmpty(person.getCachedSurname()), nullToEmpty(oldSnapshot.getRawSurname()));

        PersonSex oldMappedSex = oldSnapshot != null ? mapGedcomSexToEnum(oldSnapshot.getRawSex()) : null;
        boolean sexEdited = oldSnapshot != null
                && person.getSex() != null
                && person.getSex() != oldMappedSex;

        LifeState oldMappedLifeState = oldSnapshot != null
                ? (Boolean.TRUE.equals(oldSnapshot.getRawDeathIndicated()) ? LifeState.DECEASED : LifeState.LIVING)
                : null;
        boolean lifeStateEdited = oldSnapshot != null
                && person.getLifeState() != null
                && person.getLifeState() != oldMappedLifeState;

        if (!givenNameEdited) {
            person.setCachedGivenName(gedIndi.getGivenName());
        }
        if (!surnameEdited) {
            person.setCachedSurname(gedIndi.getSurname());
        }
        if (!sexEdited) {
            person.setSex(mapGedcomSexToEnum(gedIndi.getSex()));
        }
        if (!lifeStateEdited) {
            person.setLifeState(gedIndi.isDeathIndicated() ? LifeState.DECEASED : LifeState.LIVING);
        }

        PersonGedcomData rawData = person.getGedcomData();
        String previousBurialPlace = oldSnapshot != null ? oldSnapshot.getRawBurialPlace() : null;
        rawData.setGedRefId(gedIndi.getGedRefId());
        rawData.setGedUid(gedIndi.getGedUid());
        rawData.setRawGivenName(gedIndi.getGivenName());
        rawData.setRawSurname(gedIndi.getSurname());
        rawData.setRawSex(gedIndi.getSex());
        rawData.setRawDeathIndicated(gedIndi.isDeathIndicated());
        rawData.setRawBirthDate(gedIndi.getBirthDate());
        rawData.setRawBirthPlace(gedIndi.getBirthPlace());
        rawData.setRawDeathDate(gedIndi.getDeathDate());
        rawData.setRawDeathPlace(gedIndi.getDeathPlace());
        rawData.setRawCauseOfDeath(gedIndi.getCauseOfDeath());
        rawData.setRawBurialPlace(gedIndi.getBurialPlace());
        rawData.setLastImportedAt(LocalDateTime.now());

        person = personRepository.save(person);
        updatePersonName(person, person.getCachedGivenName(), person.getCachedSurname());

        String personFullName = ((person.getCachedGivenName() != null ? person.getCachedGivenName() : "") + " "
                + (person.getCachedSurname() != null ? person.getCachedSurname() : "")).trim();
        if (!isUpdate) {
            activityLogService.logActivity(
                    ActivityActionType.PERSON_CREATED,
                    "Dodano osobę: " + personFullName,
                    "PERSON",
                    person.getId()
            );
        } else if (hasPersonRawDataChanged(gedIndi, oldSnapshot)) {
            activityLogService.logActivity(
                    ActivityActionType.PERSON_UPDATED,
                    "Zaktualizowano dane osoby: " + personFullName,
                    "PERSON",
                    person.getId()
            );
        }

        // BIRTH EVENT (3-way merge)
        boolean hasNewBirth = gedIndi.getBirthDate() != null || gedIndi.getBirthPlace() != null;
        boolean birthDateEdited = isEventDateEdited(person.getBirthEvent(), oldSnapshot != null ? oldSnapshot.getRawBirthDate() : null);
        boolean birthPlaceEdited = isEventPlaceEdited(person.getBirthEvent(), oldSnapshot != null ? oldSnapshot.getRawBirthPlace() : null);
        boolean hadBirthBefore = person.getBirthEvent() != null;

        if (hasNewBirth || birthDateEdited || birthPlaceEdited) {
            if (person.getBirthEvent() != null || hasNewBirth) {
                Event savedBirth = processPersonEventWithMerge(
                        gedIndi.getBirthDate(),
                        gedIndi.getBirthPlace(),
                        null,
                        birthDateEdited,
                        birthPlaceEdited,
                        false,
                        person,
                        birthRole,
                        person.getBirthEvent(),
                        null
                );
                person.setBirthEvent(savedBirth);
                if (!hadBirthBefore) {
                    activityLogService.logActivity(
                            ActivityActionType.EVENT_CREATED,
                            "Dodano wydarzenie: Narodziny (" + personFullName + ")",
                            "EVENT",
                            savedBirth.getId()
                    );
                } else if (oldSnapshot != null && (!Objects.equals(gedIndi.getBirthDate(), oldSnapshot.getRawBirthDate())
                        || !Objects.equals(gedIndi.getBirthPlace(), oldSnapshot.getRawBirthPlace()))) {
                    activityLogService.logActivity(
                            ActivityActionType.EVENT_UPDATED,
                            "Zaktualizowano wydarzenie: Narodziny (" + personFullName + ")",
                            "EVENT",
                            savedBirth.getId()
                    );
                }
            }
        } else if (person.getBirthEvent() != null) {
            Event oldBirth = person.getBirthEvent();
            person.setBirthEvent(null);
            personRepository.save(person);
            eventRepository.delete(oldBirth);
            activityLogService.logActivity(
                    ActivityActionType.EVENT_DELETED,
                    "Usunięto wydarzenie: Narodziny (" + personFullName + ")",
                    "EVENT",
                    null
            );
        }

        // DEATH EVENT (3-way merge)
        boolean hasNewDeathDetails = gedIndi.getDeathDate() != null
                || gedIndi.getDeathPlace() != null
                || gedIndi.getCauseOfDeath() != null;
        boolean deathDateEdited = isEventDateEdited(person.getDeathEvent(), oldSnapshot != null ? oldSnapshot.getRawDeathDate() : null);
        boolean deathPlaceEdited = isEventPlaceEdited(person.getDeathEvent(), oldSnapshot != null ? oldSnapshot.getRawDeathPlace() : null);
        boolean causeEdited = isEventCauseEdited(person.getDeathEvent(), oldSnapshot != null ? oldSnapshot.getRawCauseOfDeath() : null);
        boolean hadDeathBefore = person.getDeathEvent() != null;

        if (hasNewDeathDetails || deathDateEdited || deathPlaceEdited || causeEdited) {
            if (person.getDeathEvent() != null || hasNewDeathDetails) {
                Event savedDeath = processPersonEventWithMerge(
                        gedIndi.getDeathDate(),
                        gedIndi.getDeathPlace(),
                        gedIndi.getCauseOfDeath(),
                        deathDateEdited,
                        deathPlaceEdited,
                        causeEdited,
                        person,
                        deathRole,
                        person.getDeathEvent(),
                        causeOfDeathDef
                );
                person.setDeathEvent(savedDeath);
                if (!hadDeathBefore) {
                    activityLogService.logActivity(
                            ActivityActionType.EVENT_CREATED,
                            "Dodano wydarzenie: Śmierć (" + personFullName + ")",
                            "EVENT",
                            savedDeath.getId()
                    );
                } else if (oldSnapshot != null && (!Objects.equals(gedIndi.getDeathDate(), oldSnapshot.getRawDeathDate())
                        || !Objects.equals(gedIndi.getDeathPlace(), oldSnapshot.getRawDeathPlace())
                        || !Objects.equals(gedIndi.getCauseOfDeath(), oldSnapshot.getRawCauseOfDeath()))) {
                    activityLogService.logActivity(
                            ActivityActionType.EVENT_UPDATED,
                            "Zaktualizowano wydarzenie: Śmierć (" + personFullName + ")",
                            "EVENT",
                            savedDeath.getId()
                    );
                }
            }
        } else if (person.getDeathEvent() != null) {
            Event oldDeath = person.getDeathEvent();
            person.setDeathEvent(null);
            personRepository.save(person);
            eventRepository.delete(oldDeath);
            activityLogService.logActivity(
                    ActivityActionType.EVENT_DELETED,
                    "Usunięto wydarzenie: Śmierć (" + personFullName + ")",
                    "EVENT",
                    null
            );
        }

        // BURIAL & GRAVE
        processBurialWithMerge(gedIndi.getBurialPlace(), previousBurialPlace, person, personFullName, burialRole);

        return personRepository.save(person);
    }

    private void processBurialWithMerge(
            String newBurialPlace,
            String previousBurialPlace,
            Person person,
            String personFullName,
            EventTypeParticipantRole burialRole
    ) {
        List<Burial> existingBurials = burialRepository.findByPerson(person);
        Burial currentBurial = existingBurials.stream()
                .filter(b -> Boolean.TRUE.equals(b.getIsCurrent()))
                .findFirst()
                .orElseGet(() -> existingBurials.isEmpty() ? null : existingBurials.getFirst());

        if (newBurialPlace != null) {
            Event existingBurialEvent = currentBurial != null ? currentBurial.getBurialEvent() : null;
            Event savedBurialEvent = processPersonEventWithMerge(
                    null,
                    null,
                    null,
                    true,
                    true,
                    false,
                    person,
                    burialRole,
                    existingBurialEvent,
                    null
            );

            if (currentBurial == null) {
                Grave grave = graveRepository.save(new Grave());
                Burial burial = new Burial();
                burial.setGrave(grave);
                burial.setPerson(person);
                burial.setBurialEvent(savedBurialEvent);
                burial.setIsCurrent(true);
                burial.setPlaceDescription(newBurialPlace);
                burialRepository.save(burial);

                activityLogService.logActivity(
                        ActivityActionType.GRAVE_CREATED,
                        "Dodano grób: " + newBurialPlace + " (" + personFullName + ")",
                        "BURIAL",
                        person.getId()
                );
            } else {
                currentBurial.setBurialEvent(savedBurialEvent);
                boolean placeDescEdited = previousBurialPlace != null
                        && !Objects.equals(currentBurial.getPlaceDescription(), previousBurialPlace);
                if (!placeDescEdited) {
                    currentBurial.setPlaceDescription(newBurialPlace);
                }
                burialRepository.save(currentBurial);

                if (!Objects.equals(newBurialPlace, previousBurialPlace)) {
                    activityLogService.logActivity(
                            ActivityActionType.GRAVE_UPDATED,
                            "Zaktualizowano grób: " + newBurialPlace + " (" + personFullName + ")",
                            "BURIAL",
                            person.getId()
                    );
                }
            }
        } else if (currentBurial != null && previousBurialPlace != null) {
            Grave grave = currentBurial.getGrave();
            boolean sharedGrave = grave != null && burialRepository.findByGrave(grave).size() > 1;
            boolean customized = isBurialOrGraveEdited(currentBurial, previousBurialPlace)
                    || sharedGrave
                    || existingBurials.size() > 1;

            if (customized) {
                if (Objects.equals(currentBurial.getPlaceDescription(), previousBurialPlace)) {
                    currentBurial.setPlaceDescription(null);
                    burialRepository.save(currentBurial);
                }
            } else {
                Event burEvt = currentBurial.getBurialEvent();
                currentBurial.setBurialEvent(null);
                burialRepository.delete(currentBurial);
                burialRepository.flush();
                if (burEvt != null) {
                    eventRepository.delete(burEvt);
                }
                activityLogService.logActivity(
                        ActivityActionType.GRAVE_DELETED,
                        "Usunięto grób: " + previousBurialPlace + " (" + personFullName + ")",
                        "BURIAL",
                        null
                );
            }
        }
    }

    private Family applyFamily(
            ParsedGedcomFamilyDto gedFam,
            FamilyDecisionDto decision,
            String sourceSystem,
            Map<String, Long> resolvedGedRefToPersonId,
            EventTypeParticipantRole weddingRole
    ) {
        Long husbandId = gedFam.getHusbandGedRefId() != null
                ? resolvedGedRefToPersonId.get(gedFam.getHusbandGedRefId()) : null;
        Long wifeId = gedFam.getWifeGedRefId() != null
                ? resolvedGedRefToPersonId.get(gedFam.getWifeGedRefId()) : null;

        Person husband = husbandId != null ? personRepository.findById(husbandId).orElse(null) : null;
        Person wife = wifeId != null ? personRepository.findById(wifeId).orElse(null) : null;

        if (husband == null && wife == null) {
            return null;
        }

        boolean isUpdate = decision != null
                && decision.getAction() == DecisionAction.MATCH
                && decision.getTargetFamilyId() != null;

        Family family;
        String oldRawStatus = null;
        String oldRawWeddingDate = null;
        String oldRawWeddingPlace = null;
        Map<String, OldChildGedcomSnapshot> oldRawChildren = new HashMap<>();

        if (isUpdate) {
            family = familyRepository.findById(decision.getTargetFamilyId())
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Target family not found: " + decision.getTargetFamilyId()
                    ));
            if (family.getGedcomData() != null) {
                oldRawStatus = family.getGedcomData().getRawStatus();
                oldRawWeddingDate = family.getGedcomData().getRawWeddingDate();
                oldRawWeddingPlace = family.getGedcomData().getRawWeddingPlace();
                for (FamilyChildGedcomData rc : family.getGedcomData().getChildren()) {
                    oldRawChildren.put(
                            rc.getRawChildRefId(),
                            new OldChildGedcomSnapshot(rc.getRawPedigree(), rc.getRawAdoptedBy())
                    );
                }
            } else {
                FamilyGedcomData gd = new FamilyGedcomData();
                gd.setFamily(family);
                family.setGedcomData(gd);
            }
        } else {
            family = new Family();
            FamilyGedcomData gd = new FamilyGedcomData();
            gd.setFamily(family);
            family.setGedcomData(gd);
        }

        family.addExternalId(gedFam.getGedUid(), sourceSystem);
        family.setHusband(husband);
        family.setWife(wife);

        UserCode newStatus = findSystemCode(CodeCategory.FAMILY_STATUS.name(), gedFam.getStatusCode());
        boolean statusEdited = isUpdate
                && oldRawStatus != null
                && family.getStatus() != null
                && !Objects.equals(family.getStatus().getCode(), oldRawStatus);
        if (!statusEdited) {
            family.setStatus(newStatus);
        }

        FamilyGedcomData raw = family.getGedcomData();
        raw.setGedRefId(gedFam.getGedRefId());
        raw.setGedUid(gedFam.getGedUid());
        raw.setRawHusbandRefId(gedFam.getHusbandGedRefId());
        raw.setRawWifeRefId(gedFam.getWifeGedRefId());
        raw.setRawStatus(newStatus.getCode());
        raw.setLastImportedAt(LocalDateTime.now());

        family = familyRepository.save(family);

        boolean hasNewWedding = gedFam.getWeddingDate() != null || gedFam.getWeddingPlace() != null;
        boolean weddingDateEdited = isUpdate && isEventDateEdited(family.getPrimaryWedding(), oldRawWeddingDate);
        boolean weddingPlaceEdited = isUpdate && isEventPlaceEdited(family.getPrimaryWedding(), oldRawWeddingPlace);
        boolean hadWeddingBefore = family.getPrimaryWedding() != null;
        String coupleNames = ((husband != null ? husband.getCachedGivenName() + " " + husband.getCachedSurname() : "")
                + (husband != null && wife != null ? " & " : "")
                + (wife != null ? wife.getCachedGivenName() + " " + wife.getCachedSurname() : "")).trim();

        if (hasNewWedding || weddingDateEdited || weddingPlaceEdited) {
            raw.setRawWeddingDate(gedFam.getWeddingDate());
            raw.setRawWeddingPlace(gedFam.getWeddingPlace());
            if (family.getPrimaryWedding() != null || hasNewWedding) {
                Event weddingEvent = processWeddingEventWithMerge(
                        gedFam.getWeddingDate(),
                        gedFam.getWeddingPlace(),
                        weddingDateEdited,
                        weddingPlaceEdited,
                        family,
                        weddingRole
                );
                family.setPrimaryWedding(weddingEvent);
                if (!hadWeddingBefore) {
                    activityLogService.logActivity(
                            ActivityActionType.EVENT_CREATED,
                            "Dodano wydarzenie: Ślub (" + coupleNames + ")",
                            "EVENT",
                            weddingEvent.getId()
                    );
                } else if (!Objects.equals(gedFam.getWeddingDate(), oldRawWeddingDate)
                        || !Objects.equals(gedFam.getWeddingPlace(), oldRawWeddingPlace)) {
                    activityLogService.logActivity(
                            ActivityActionType.EVENT_UPDATED,
                            "Zaktualizowano wydarzenie: Ślub (" + coupleNames + ")",
                            "EVENT",
                            weddingEvent.getId()
                    );
                }
            }
        } else if (family.getPrimaryWedding() != null) {
            Event oldWedding = family.getPrimaryWedding();
            family.setPrimaryWedding(null);
            raw.setRawWeddingDate(null);
            raw.setRawWeddingPlace(null);
            familyRepository.save(family);
            eventRepository.delete(oldWedding);
            activityLogService.logActivity(
                    ActivityActionType.EVENT_DELETED,
                    "Usunięto wydarzenie: Ślub (" + coupleNames + ")",
                    "EVENT",
                    null
            );
        } else {
            raw.setRawWeddingDate(null);
            raw.setRawWeddingPlace(null);
        }

        processFamilyChildrenWithMerge(family, gedFam, resolvedGedRefToPersonId, oldRawChildren);
        return familyRepository.save(family);
    }

    private void processAbsentPeople(
            Set<Long> activePersonIdsInImport,
            Map<Long, AbsentPersonAction> absentPersonDecisions
    ) {
        List<Person> initialAbsentPeople = personRepository.findAll().stream()
                .filter(p -> !activePersonIdsInImport.contains(p.getId()))
                .toList();

        if (initialAbsentPeople.isEmpty()) {
            return;
        }

        Map<Long, AbsentPersonAction> resolvedActions = new HashMap<>();
        for (Person absentPerson : initialAbsentPeople) {
            AbsentPersonAction action = resolveAbsentPersonAction(absentPerson, absentPersonDecisions);
            if (action == AbsentPersonAction.DELETE) {
                List<String> blockReasons = getPersonDeletionBlockReasons(absentPerson);
                if (!blockReasons.isEmpty()) {
                    throw new IllegalArgumentException(
                            "Cannot delete person " + absentPerson.getId() + " because: " + String.join("; ", blockReasons)
                    );
                }
            }
            resolvedActions.put(absentPerson.getId(), action);
        }

        entityManager.clear();

        Set<Long> absentIds = resolvedActions.keySet();

        List<Family> remainingFamilies = familyRepository.findAll();
        for (Family f : remainingFamilies) {
            boolean changed = false;
            if (f.getHusband() != null && absentIds.contains(f.getHusband().getId())) {
                f.setHusband(null);
                changed = true;
            }
            if (f.getWife() != null && absentIds.contains(f.getWife().getId())) {
                f.setWife(null);
                changed = true;
            }

            Iterator<FamilyChild> childIt = f.getChildren().iterator();
            while (childIt.hasNext()) {
                FamilyChild fc = childIt.next();
                if (absentIds.contains(fc.getChild().getId())) {
                    childIt.remove();
                    familyChildRepository.delete(fc);
                    changed = true;
                }
            }

            if (changed) {
                if (f.getHusband() == null && f.getWife() == null) {
                    familyRepository.delete(f);
                } else {
                    if (f.getPrimaryWedding() != null) {
                        f.getPrimaryWedding().getParticipants()
                                .removeIf(ep -> ep.getPerson() != null && absentIds.contains(ep.getPerson().getId()));
                        for (Event sub : f.getPrimaryWedding().getSubEvents()) {
                            sub.getParticipants()
                                    .removeIf(ep -> ep.getPerson() != null && absentIds.contains(ep.getPerson().getId()));
                        }
                    }
                    familyRepository.save(f);
                }
            }
        }
        familyRepository.flush();
        entityManager.clear();

        List<Person> absentPeople = personRepository.findAllById(absentIds);
        for (Person absentPerson : absentPeople) {
            AbsentPersonAction action = resolvedActions.get(absentPerson.getId());
            String absentName = ((absentPerson.getCachedGivenName() != null ? absentPerson.getCachedGivenName() : "") + " "
                    + (absentPerson.getCachedSurname() != null ? absentPerson.getCachedSurname() : "")).trim();
            boolean wasAlreadyArchived = Boolean.TRUE.equals(absentPerson.getIsArchived());

            if (action == AbsentPersonAction.ARCHIVE) {
                absentPerson.setIsArchived(true);
                absentPerson.setGedcomData(null);
                personRepository.save(absentPerson);
                if (!wasAlreadyArchived) {
                    activityLogService.logActivity(
                            ActivityActionType.PERSON_ARCHIVED,
                            "Zarchiwizowano osobę: " + absentName,
                            "PERSON",
                            absentPerson.getId()
                    );
                }
            } else {
                for (User u : userRepository.findAll()) {
                    if (u.getPerson() != null && u.getPerson().getId().equals(absentPerson.getId())) {
                        u.setPerson(null);
                        userRepository.save(u);
                    }
                }
                userRepository.flush();
                burialRepository.findByPerson(absentPerson).forEach(b -> {
                    b.setBurialEvent(null);
                    burialRepository.delete(b);
                });
                burialRepository.flush();
                personRepository.delete(absentPerson);
                activityLogService.logActivity(
                        ActivityActionType.PERSON_DELETED,
                        "Usunięto osobę: " + absentName,
                        "PERSON",
                        null
                );
            }
        }
        personRepository.flush();
    }

    private AbsentPersonAction resolveAbsentPersonAction(
            Person absentPerson,
            Map<Long, AbsentPersonAction> absentPersonDecisions
    ) {
        if (absentPersonDecisions != null && absentPersonDecisions.containsKey(absentPerson.getId())) {
            return absentPersonDecisions.get(absentPerson.getId());
        }
        if (Boolean.TRUE.equals(absentPerson.getIsArchived())) {
            return AbsentPersonAction.ARCHIVE;
        }
        return getPersonDeletionBlockReasons(absentPerson).isEmpty()
                ? AbsentPersonAction.DELETE
                : AbsentPersonAction.ARCHIVE;
    }

    private Event processPersonEventWithMerge(
            String newRawDate,
            String newRawPlace,
            String newRawCause,
            boolean dateEdited,
            boolean placeEdited,
            boolean causeEdited,
            Person person,
            EventTypeParticipantRole role,
            Event existingEvent,
            AttributeDefinition attrDef
    ) {
        Event event = existingEvent != null ? existingEvent : new Event();
        event.setEventType(role.getEventType());
        event.getAssignedTypes().add(role.getEventType());

        if (!dateEdited) {
            event.setStartDate(null);
            event.setEndDate(null);
            event.setCachedStartSortDateTime(null);
            event.setCachedEndSortDateTime(null);

            if (newRawDate != null) {
                var parsedDate = dateParser.parse(newRawDate);
                event.setStartDate(parsedDate.getStartDate());
                event.setEndDate(parsedDate.getEndDate());
                if (parsedDate.getStartDate() != null) {
                    event.setCachedStartSortDateTime(calculateAverageDate(parsedDate.getStartDate()));
                }
                if (parsedDate.getEndDate() != null) {
                    event.setCachedEndSortDateTime(calculateAverageDate(parsedDate.getEndDate()));
                }
            }
        }

        if (!placeEdited) {
            if (newRawPlace != null) {
                Location location = locationRepository.findByName(newRawPlace)
                        .orElseGet(() -> locationRepository.save(new Location(newRawPlace)));
                event.setMainLocation(location);
                event = eventRepository.save(event);
                eventRepository.flush();

                Event finalEvent = event;
                EventLocation el = eventLocationRepository.findByEvent(event).orElseGet(() -> {
                    EventLocation newEl = new EventLocation();
                    newEl.setEvent(finalEvent);
                    return newEl;
                });
                el.setLocation(location);
                eventLocationRepository.save(el);
                eventLocationRepository.flush();
            } else {
                event.setMainLocation(null);
                event = eventRepository.save(event);
                eventRepository.flush();
                eventLocationRepository.findByEvent(event).ifPresent(el -> {
                    eventLocationRepository.delete(el);
                    eventLocationRepository.flush();
                });
            }
        } else {
            event = eventRepository.save(event);
            eventRepository.flush();
        }

        if (existingEvent == null) {
            EventParticipant participant = new EventParticipant(event, person, role);
            eventParticipantRepository.save(participant);
            event.addParticipant(participant);
        }

        if (attrDef != null && !causeEdited) {
            if (newRawCause != null && !newRawCause.isBlank()) {
                eventAttrValueRepository.deleteByEvent(event);
                eventAttrValueRepository.flush();
                saveEventAttribute(event, attrDef, newRawCause);
            } else {
                eventAttrValueRepository.deleteByEvent(event);
            }
        }

        return event;
    }

    private Event processWeddingEventWithMerge(
            String newRawDate,
            String newRawPlace,
            boolean dateEdited,
            boolean placeEdited,
            Family family,
            EventTypeParticipantRole role
    ) {
        Event event = family.getPrimaryWedding() != null ? family.getPrimaryWedding() : new Event();
        event.setEventType(role.getEventType());
        event.getAssignedTypes().add(role.getEventType());

        if (!dateEdited) {
            event.setStartDate(null);
            event.setEndDate(null);
            event.setCachedStartSortDateTime(null);
            event.setCachedEndSortDateTime(null);

            if (newRawDate != null) {
                var parsedDate = dateParser.parse(newRawDate);
                event.setStartDate(parsedDate.getStartDate());
                event.setEndDate(parsedDate.getEndDate());
                if (parsedDate.getStartDate() != null) {
                    event.setCachedStartSortDateTime(calculateAverageDate(parsedDate.getStartDate()));
                }
                if (parsedDate.getEndDate() != null) {
                    event.setCachedEndSortDateTime(calculateAverageDate(parsedDate.getEndDate()));
                }
            }
        }

        if (!placeEdited) {
            if (newRawPlace != null) {
                Location loc = locationRepository.findByName(newRawPlace)
                        .orElseGet(() -> locationRepository.save(new Location(newRawPlace)));
                event.setMainLocation(loc);
                event = eventRepository.save(event);
                eventRepository.flush();

                Event finalEvent = event;
                EventLocation el = eventLocationRepository.findByEvent(event).orElseGet(() -> {
                    EventLocation newEl = new EventLocation();
                    newEl.setEvent(finalEvent);
                    return newEl;
                });
                el.setLocation(loc);
                eventLocationRepository.save(el);
                eventLocationRepository.flush();
            } else {
                event.setMainLocation(null);
                event = eventRepository.save(event);
                eventRepository.flush();
                eventLocationRepository.findByEvent(event).ifPresent(el -> {
                    eventLocationRepository.delete(el);
                    eventLocationRepository.flush();
                });
            }
        } else {
            event = eventRepository.save(event);
            eventRepository.flush();
        }

        event.getParticipants().removeIf(ep -> {
            if (ep.getPerson() == null) return false;
            Long pid = ep.getPerson().getId();
            boolean isHusb = family.getHusband() != null && family.getHusband().getId().equals(pid);
            boolean isWife = family.getWife() != null && family.getWife().getId().equals(pid);
            return !isHusb && !isWife;
        });

        if (family.getHusband() != null) {
            addParticipantIfNotExists(event, family.getHusband(), role);
        }
        if (family.getWife() != null) {
            addParticipantIfNotExists(event, family.getWife(), role);
        }

        event = eventRepository.save(event);

        // Ensure child event WEDDING_CEREMONY is linked under parent WEDDING event
        UserCode ceremonyType = findSystemCode(CodeCategory.EVENT_TYPE.name(), EventType.WEDDING_CEREMONY.name());
        EventTypeParticipantRole ceremonyRole = getEtprOrThrow(ceremonyType, role.getParticipantRole());

        Event finalParentWedding = event;
        Event ceremonySubEvent = event.getSubEvents().stream()
                .filter(sub -> EventType.WEDDING_CEREMONY.name().equals(sub.getEventType().getCode()))
                .findFirst()
                .orElseGet(() -> {
                    Event sub = new Event();
                    sub.setEventType(ceremonyType);
                    sub.getAssignedTypes().add(ceremonyType);
                    sub.setParentEvent(finalParentWedding);
                    finalParentWedding.getSubEvents().add(sub);
                    return sub;
                });

        if (!dateEdited) {
            ceremonySubEvent.setStartDate(null);
            ceremonySubEvent.setEndDate(null);
            ceremonySubEvent.setCachedStartSortDateTime(event.getCachedStartSortDateTime());
            ceremonySubEvent.setCachedEndSortDateTime(event.getCachedEndSortDateTime());
            if (newRawDate != null) {
                var parsedCeremonyDate = dateParser.parse(newRawDate);
                ceremonySubEvent.setStartDate(parsedCeremonyDate.getStartDate());
                ceremonySubEvent.setEndDate(parsedCeremonyDate.getEndDate());
            }
        }
        if (!placeEdited) {
            ceremonySubEvent.setMainLocation(event.getMainLocation());
        }
        ceremonySubEvent = eventRepository.save(ceremonySubEvent);

        boolean hasParentLink = ceremonySubEvent.getParentLinks().stream()
                .anyMatch(l -> l.getParentEvent() != null && Objects.equals(l.getParentEvent().getId(), finalParentWedding.getId()));
        if (!hasParentLink) {
            ceremonySubEvent.getParentLinks().add(new EventParentLink(ceremonySubEvent, finalParentWedding, 0));
        }

        ceremonySubEvent.getParticipants().removeIf(ep -> {
            if (ep.getPerson() == null) return false;
            Long pid = ep.getPerson().getId();
            boolean isHusb = family.getHusband() != null && family.getHusband().getId().equals(pid);
            boolean isWife = family.getWife() != null && family.getWife().getId().equals(pid);
            return !isHusb && !isWife;
        });
        if (family.getHusband() != null) {
            addParticipantIfNotExists(ceremonySubEvent, family.getHusband(), ceremonyRole);
        }
        if (family.getWife() != null) {
            addParticipantIfNotExists(ceremonySubEvent, family.getWife(), ceremonyRole);
        }
        eventRepository.save(ceremonySubEvent);

        return eventRepository.save(event);
    }

    private boolean isEventDateEdited(Event existingEvent, String oldRawDate) {
        if (existingEvent == null) {
            return false;
        }
        if (oldRawDate == null) {
            return existingEvent.getStartDate() != null || existingEvent.getEndDate() != null;
        }
        GedcomDateParser.DateParseResult expected = dateParser.parse(oldRawDate);
        return !dateDescriptorsEqual(existingEvent.getStartDate(), expected.getStartDate())
                || !dateDescriptorsEqual(existingEvent.getEndDate(), expected.getEndDate());
    }

    private boolean isEventPlaceEdited(Event existingEvent, String oldRawPlace) {
        if (existingEvent == null) {
            return false;
        }
        String currentPlace = existingEvent.getMainLocation() != null
                ? existingEvent.getMainLocation().getName() : null;
        return !Objects.equals(currentPlace, oldRawPlace);
    }

    private boolean isEventCauseEdited(Event existingEvent, String oldRawCause) {
        if (existingEvent == null) {
            return false;
        }
        String currentCause = eventAttrValueRepository.findByEvent(existingEvent).stream()
                .map(eav -> eav.getAttributeDictionaryValue().getCode())
                .findFirst()
                .orElse(null);
        return !Objects.equals(currentCause, oldRawCause);
    }

    private boolean dateDescriptorsEqual(DateDescriptor d1, DateDescriptor d2) {
        if (d1 == d2) return true;
        if (d1 == null || d2 == null) return false;
        return d1.getDateType() == d2.getDateType()
                && Objects.equals(d1.getFreeText(), d2.getFreeText())
                && d1.getStartQualifier() == d2.getStartQualifier()
                && Objects.equals(d1.getStartYear(), d2.getStartYear())
                && Objects.equals(d1.getStartMonth(), d2.getStartMonth())
                && Objects.equals(d1.getStartDay(), d2.getStartDay())
                && d1.getStartTimeQualifier() == d2.getStartTimeQualifier()
                && Objects.equals(d1.getStartHour(), d2.getStartHour())
                && Objects.equals(d1.getStartMinute(), d2.getStartMinute())
                && Objects.equals(d1.getStartSecond(), d2.getStartSecond())
                && d1.getEndQualifier() == d2.getEndQualifier()
                && Objects.equals(d1.getEndYear(), d2.getEndYear())
                && Objects.equals(d1.getEndMonth(), d2.getEndMonth())
                && Objects.equals(d1.getEndDay(), d2.getEndDay())
                && d1.getEndTimeQualifier() == d2.getEndTimeQualifier()
                && Objects.equals(d1.getEndHour(), d2.getEndHour())
                && Objects.equals(d1.getEndMinute(), d2.getEndMinute())
                && Objects.equals(d1.getEndSecond(), d2.getEndSecond());
    }

    private PersonGedcomData copyPersonGedcomData(PersonGedcomData source) {
        PersonGedcomData copy = new PersonGedcomData();
        copy.setGedRefId(source.getGedRefId());
        copy.setGedUid(source.getGedUid());
        copy.setRawGivenName(source.getRawGivenName());
        copy.setRawSurname(source.getRawSurname());
        copy.setRawSex(source.getRawSex());
        copy.setRawDeathIndicated(source.getRawDeathIndicated());
        copy.setRawBirthDate(source.getRawBirthDate());
        copy.setRawBirthPlace(source.getRawBirthPlace());
        copy.setRawDeathDate(source.getRawDeathDate());
        copy.setRawDeathPlace(source.getRawDeathPlace());
        copy.setRawCauseOfDeath(source.getRawCauseOfDeath());
        copy.setRawBurialPlace(source.getRawBurialPlace());
        return copy;
    }

    private void addParticipantIfNotExists(Event event, Person person, EventTypeParticipantRole role) {
        boolean exists = event.getParticipants().stream()
                .anyMatch(p -> p.getPerson() != null && p.getPerson().getId().equals(person.getId()));
        if (!exists) {
            EventParticipant part = new EventParticipant(event, person, role);
            eventParticipantRepository.save(part);
            event.addParticipant(part);
        }
    }

    private void updatePersonName(Person person, String givenName, String surname) {
        PersonName name = personNameRepository.findByPersonAndType(person, PersonNameType.BIRTH.name())
                .orElseGet(() -> new PersonName(person, PersonNameType.BIRTH.name(), givenName, surname, true));
        name.setGivenName(givenName);
        name.setSurname(surname);
        name.setIsCurrent(true);
        personNameRepository.save(name);
    }

    private void saveEventAttribute(Event event, AttributeDefinition definition, String value) {
        AttributeDictionaryValue dictValue = attrDictValueRepository
                .findByAttributeDefinitionAndCode(definition, value)
                .orElseGet(() -> {
                    AttributeDictionaryValue newValue = new AttributeDictionaryValue();
                    newValue.setAttributeDefinition(definition);
                    newValue.setCode(value);
                    newValue.setIsSystem(false);
                    return attrDictValueRepository.save(newValue);
                });

        EventAttributeValue eventAttr = new EventAttributeValue();
        eventAttr.setEvent(event);
        eventAttr.setAttributeDictionaryValue(dictValue);
        eventAttrValueRepository.save(eventAttr);
    }

    private void cleanUpOrphans() {
        eventRepository.deleteOrphanChildEvents();
        eventRepository.deleteOrphanEvents();
        dateDescriptorRepository.deleteOrphanDateDescriptors();
        graveRepository.deleteOrphanGraves();
        locationRepository.deleteOrphanLocations();
        attrDictValueRepository.deleteOrphanValues();
    }

    private UserCode findSystemCode(String category, String code) {
        return userCodeRepository.findByCategoryAndCode(category, code)
                .orElseThrow(() -> new RuntimeException("System code " + category + "." + code + " not found"));
    }

    private EventTypeParticipantRole getEtprOrThrow(UserCode type, UserCode role) {
        return etprRepository.findByEventTypeAndParticipantRole(type, role)
                .orElseThrow(() -> new IllegalStateException(
                        String.format("Missing configuration: %s - %s", type.getCode(), role.getCode())
                ));
    }

    private LocalDateTime calculateAverageDate(DateDescriptor dd) {
        if (dd.getSortDateTimeMin() != null && dd.getSortDateTimeMax() != null) {
            long halfSeconds = Duration.between(dd.getSortDateTimeMin(), dd.getSortDateTimeMax()).getSeconds() / 2;
            return dd.getSortDateTimeMin().plusSeconds(halfSeconds);
        }
        return null;
    }

    private PersonSex mapGedcomSexToEnum(String sex) {
        if (sex == null) return PersonSex.UNKNOWN;
        return switch (sex.toUpperCase().trim()) {
            case "M" -> PersonSex.MALE;
            case "F" -> PersonSex.FEMALE;
            default -> PersonSex.UNKNOWN;
        };
    }

    private record OldChildGedcomSnapshot(String rawPedigree, String rawAdoptedBy) {}

    private void processFamilyChildrenWithMerge(
            Family family,
            ParsedGedcomFamilyDto gedFam,
            Map<String, Long> resolvedGedRefToPersonId,
            Map<String, OldChildGedcomSnapshot> oldRawChildren
    ) {
        Map<Long, ParsedGedcomChildLinkDto> targetChildLinks = new LinkedHashMap<>();
        if (gedFam.getChildren() != null) {
            for (ParsedGedcomChildLinkDto link : gedFam.getChildren()) {
                Long childPersonId = resolvedGedRefToPersonId.get(link.getChildGedRefId());
                if (childPersonId != null) {
                    targetChildLinks.put(childPersonId, link);
                }
            }
        }

        Iterator<FamilyChild> iterator = family.getChildren().iterator();
        while (iterator.hasNext()) {
            FamilyChild fc = iterator.next();
            if (!targetChildLinks.containsKey(fc.getChild().getId())) {
                iterator.remove();
                familyChildRepository.delete(fc);
            }
        }
        familyRepository.save(family);
        familyRepository.flush();

        family.getGedcomData().getChildren().clear();

        for (Map.Entry<Long, ParsedGedcomChildLinkDto> entry : targetChildLinks.entrySet()) {
            Long childPersonId = entry.getKey();
            ParsedGedcomChildLinkDto link = entry.getValue();

            personRepository.findById(childPersonId).ifPresent(childPerson -> {
                FamilyChildRelationshipType newFatherRel = resolveFatherRelationshipType(
                        link.getRawPedigree(), link.getRawAdoptedBy()
                );
                FamilyChildRelationshipType newMotherRel = resolveMotherRelationshipType(
                        link.getRawPedigree(), link.getRawAdoptedBy()
                );

                FamilyChild existingChild = family.getChildren().stream()
                        .filter(fc -> fc.getChild().getId().equals(childPersonId))
                        .findFirst()
                        .orElse(null);

                if (existingChild != null) {
                    OldChildGedcomSnapshot oldSnap = oldRawChildren.get(link.getChildGedRefId());
                    String oldPed = oldSnap != null ? oldSnap.rawPedigree() : null;
                    String oldAdop = oldSnap != null ? oldSnap.rawAdoptedBy() : null;

                    FamilyChildRelationshipType oldExpectedFatherRel = resolveFatherRelationshipType(oldPed, oldAdop);
                    FamilyChildRelationshipType oldExpectedMotherRel = resolveMotherRelationshipType(oldPed, oldAdop);

                    if (existingChild.getFatherRelationshipType() == oldExpectedFatherRel) {
                        existingChild.setFatherRelationshipType(newFatherRel);
                    }
                    if (existingChild.getMotherRelationshipType() == oldExpectedMotherRel) {
                        existingChild.setMotherRelationshipType(newMotherRel);
                    }
                } else {
                    FamilyChild fc = new FamilyChild(family, childPerson, newFatherRel, newMotherRel);
                    family.addChild(fc);
                }

                FamilyChildGedcomData rawChild = new FamilyChildGedcomData();
                rawChild.setRawChildRefId(link.getChildGedRefId());
                rawChild.setRawPedigree(link.getRawPedigree());
                rawChild.setRawAdoptedBy(link.getRawAdoptedBy());
                family.getGedcomData().addChild(rawChild);
            });
        }
    }

    private FamilyChildRelationshipType resolveFatherRelationshipType(String rawPedigree, String rawAdoptedBy) {
        FamilyChildRelationshipType baseType = mapPedigreeToEnum(rawPedigree);
        if (rawAdoptedBy == null || rawAdoptedBy.isBlank()) {
            return baseType;
        }
        return switch (rawAdoptedBy.trim().toUpperCase()) {
            case "HUSB", "BOTH" -> FamilyChildRelationshipType.ADOPTED;
            case "WIFE" -> baseType == FamilyChildRelationshipType.FOSTER
                    ? FamilyChildRelationshipType.FOSTER
                    : FamilyChildRelationshipType.BIOLOGICAL;
            default -> baseType;
        };
    }

    private FamilyChildRelationshipType resolveMotherRelationshipType(String rawPedigree, String rawAdoptedBy) {
        FamilyChildRelationshipType baseType = mapPedigreeToEnum(rawPedigree);
        if (rawAdoptedBy == null || rawAdoptedBy.isBlank()) {
            return baseType;
        }
        return switch (rawAdoptedBy.trim().toUpperCase()) {
            case "WIFE", "BOTH" -> FamilyChildRelationshipType.ADOPTED;
            case "HUSB" -> baseType == FamilyChildRelationshipType.FOSTER
                    ? FamilyChildRelationshipType.FOSTER
                    : FamilyChildRelationshipType.BIOLOGICAL;
            default -> baseType;
        };
    }

    private FamilyChildRelationshipType mapPedigreeToEnum(String pedi) {
        if (pedi == null || pedi.isBlank()) return FamilyChildRelationshipType.BIOLOGICAL;
        return switch (pedi.trim().toUpperCase()) {
            case "BIRTH" -> FamilyChildRelationshipType.BIOLOGICAL;
            case "ADOPTED" -> FamilyChildRelationshipType.ADOPTED;
            case "FOSTER" -> FamilyChildRelationshipType.FOSTER;
            default -> FamilyChildRelationshipType.OTHER;
        };
    }

    private String nullToEmpty(String s) {
        return s == null ? "" : s;
    }

    @Transactional
    public void resetAllGenealogicalData() {
        for (User u : userRepository.findAll()) {
            if (u.getPerson() != null) {
                u.setPerson(null);
                userRepository.save(u);
            }
        }
        userRepository.flush();

        for (Person p : personRepository.findAll()) {
            if (p.getAvatarMedia() != null) {
                p.setAvatarMedia(null);
                personRepository.save(p);
            }
        }
        personRepository.flush();

        for (Grave g : graveRepository.findAll()) {
            if (g.getPrimaryMedia() != null) {
                g.setPrimaryMedia(null);
                graveRepository.save(g);
            }
        }
        graveRepository.flush();

        mediaItemRepository.deleteAll();
        mediaItemRepository.flush();

        mediaCollectionRepository.deleteAll();
        mediaCollectionRepository.flush();

        mediaStorageService.deleteAllMediaFilesOnDisk();

        familyRepository.deleteAll();
        familyRepository.flush();

        burialRepository.deleteAll();
        burialRepository.flush();

        graveRepository.deleteAll();
        graveRepository.flush();

        cemeteryRepository.deleteAll();
        cemeteryRepository.flush();

        personRepository.deleteAll();
        personRepository.flush();

        eventRepository.deleteAll();
        eventRepository.flush();

        dateDescriptorRepository.deleteOrphanDateDescriptors();
        locationRepository.deleteOrphanLocations();
        attrDictValueRepository.deleteOrphanValues();
    }

    private boolean hasPersonRawDataChanged(ParsedGedcomIndividualDto gedIndi, PersonGedcomData oldSnapshot) {
        if (oldSnapshot == null) return true;
        return !Objects.equals(nullToEmpty(gedIndi.getGivenName()), nullToEmpty(oldSnapshot.getRawGivenName()))
                || !Objects.equals(nullToEmpty(gedIndi.getSurname()), nullToEmpty(oldSnapshot.getRawSurname()))
                || !Objects.equals(gedIndi.getSex(), oldSnapshot.getRawSex())
                || gedIndi.isDeathIndicated() != Boolean.TRUE.equals(oldSnapshot.getRawDeathIndicated())
                || !Objects.equals(gedIndi.getBirthDate(), oldSnapshot.getRawBirthDate())
                || !Objects.equals(gedIndi.getBirthPlace(), oldSnapshot.getRawBirthPlace())
                || !Objects.equals(gedIndi.getDeathDate(), oldSnapshot.getRawDeathDate())
                || !Objects.equals(gedIndi.getDeathPlace(), oldSnapshot.getRawDeathPlace())
                || !Objects.equals(gedIndi.getCauseOfDeath(), oldSnapshot.getRawCauseOfDeath())
                || !Objects.equals(gedIndi.getBurialPlace(), oldSnapshot.getRawBurialPlace());
    }
}
