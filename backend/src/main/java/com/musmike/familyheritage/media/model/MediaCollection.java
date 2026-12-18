package com.musmike.familyheritage.media.model;

import com.musmike.familyheritage.common.model.DateDescriptor;
import com.musmike.familyheritage.person.model.Person;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "media_collections")
@Getter
@Setter
@NoArgsConstructor
public class MediaCollection {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, unique = true)
    private String slug;

    @Column(columnDefinition = "TEXT")
    private String description;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_collection_id")
    private MediaCollection parentCollection;

    @Column(name = "is_dated_collection", nullable = false)
    private Boolean isDatedCollection = false;

    @Column(name = "start_year")
    private Integer startYear;

    @Column(name = "end_year")
    private Integer endYear;

    @OneToOne(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "start_date_id")
    private DateDescriptor startDate;

    @OneToOne(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "end_date_id")
    private DateDescriptor endDate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "founder_person_id")
    private Person founderPerson;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
}