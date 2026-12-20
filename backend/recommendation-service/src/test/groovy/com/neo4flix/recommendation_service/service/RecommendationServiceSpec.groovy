package com.neo4flix.recommendation_service.service

import com.neo4flix.recommendation_service.DTOs.RecommendationPage
import com.neo4flix.recommendation_service.DTOs.RecommendationResponse
import com.neo4flix.recommendation_service.repository.RecommendationRepository
import spock.lang.Specification

class RecommendationServiceSpec extends Specification {

    RecommendationRepository repository = Mock()
    RecommendationService service = new RecommendationService(repository, 50)

    def 'returns activity-based recommendations with zero-based pagination'() {
        given:
        def page = new RecommendationPage([new RecommendationResponse(
                'm1', 'One', 2000, ['Drama'], 0.9d,
                null, null, null, null, null, null, null, null, null, null, null)], 0, 12, 1)

        when:
        def result = service.personalized('u1', 0, 12)

        then:
        1 * repository.hybridPage('u1', 0, 12, 0, 3.5) >> page
        0 * repository.coldStartPage(_, _, _, _, _, _)
        result == page
    }

    def 'falls back to cold start when the user has no personalized results'() {
        given:
        def empty = new RecommendationPage([], 0, 12, 0)
        def popular = new RecommendationPage(
                [new RecommendationResponse(
                        'm2', 'Two', 1999, ['Comedy'], 4.5d,
                        null, null, null, null, null, null, null, null, null, null, null)], 0, 12, 1)

        when:
        def result = service.personalized('new-user', 0, 12)

        then:
        1 * repository.hybridPage('new-user', 0, 12, 0, 3.5) >> empty
        1 * repository.coldStartPage('new-user', 0, 12, 0, 20, 50) >> popular
        result.items() == popular.items()
        result.total() == 1
    }

    def 'does not fall back on later pages so infinite scroll can end'() {
        when:
        def result = service.personalized('u1', 2, 12)

        then:
        1 * repository.hybridPage('u1', 2, 12, 24, 3.5) >>
                new RecommendationPage([], 2, 12, 5)
        0 * repository.coldStartPage(_, _, _, _, _, _)
        result.items().isEmpty()
        result.page() == 2
        result.total() == 5
    }
}
